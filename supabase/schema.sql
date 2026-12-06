-- Run this whole file once in Supabase: SQL Editor -> New query -> Run.

create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null check (char_length(title) between 1 and 100),
  trip_date date,
  destination text check (char_length(destination) <= 120),
  description text check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists cars (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  driver_name text not null check (char_length(driver_name) between 1 and 60),
  seats_total int not null check (seats_total between 1 and 20),
  departure_note text check (char_length(departure_note) <= 200),
  contact_note text check (char_length(contact_note) <= 200),
  created_at timestamptz not null default now()
);

-- car_id null = waiting list. Deleting a car sends its riders back to the waiting list.
create table if not exists passengers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  car_id uuid references cars(id) on delete set null,
  name text not null check (char_length(name) between 1 and 60),
  location_note text check (char_length(location_note) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists cars_trip_idx on cars(trip_id);
create index if not exists passengers_trip_idx on passengers(trip_id);
create index if not exists passengers_car_idx on passengers(car_id);

-- Lock the tables: no direct access for the public key. Everything goes through the functions below.
alter table trips enable row level security;
alter table cars enable row level security;
alter table passengers enable row level security;
revoke all on trips, cars, passengers from anon, authenticated;

-- ---------- helpers (not callable from the browser) ----------
create or replace function _clean(p text, p_max int, p_required boolean)
returns text language plpgsql immutable as $$
declare v text := btrim(coalesce(p, ''));
begin
  if p_required and v = '' then raise exception 'Please fill in all required fields'; end if;
  if char_length(v) > p_max then raise exception 'Text is too long (max % characters)', p_max; end if;
  return nullif(v, '');
end $$;

create or replace function _trip_id(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from trips where slug = p_slug;
  if v is null then raise exception 'Trip not found'; end if;
  return v;
end $$;

revoke execute on function _clean(text, int, boolean) from public, anon, authenticated;
revoke execute on function _trip_id(text) from public, anon, authenticated;

-- ---------- public functions ----------
create or replace function create_trip(p_title text, p_date date, p_destination text, p_description text)
returns text language plpgsql security definer set search_path = public as $$
declare v_slug text := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 16);
begin
  insert into trips (slug, title, trip_date, destination, description)
  values (v_slug, _clean(p_title, 100, true), p_date, _clean(p_destination, 120, false), _clean(p_description, 500, false));
  return v_slug;
end $$;

create or replace function get_trip(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t trips;
begin
  select * into t from trips where slug = p_slug;
  if not found then return null; end if;
  return jsonb_build_object(
    'trip', jsonb_build_object('title', t.title, 'date', t.trip_date, 'destination', t.destination, 'description', t.description),
    'cars', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'driver_name', c.driver_name, 'seats_total', c.seats_total,
        'departure_note', c.departure_note, 'contact_note', c.contact_note,
        'passengers', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'location_note', p.location_note) order by p.created_at)
          from passengers p where p.car_id = c.id), '[]'::jsonb)
      ) order by c.created_at)
      from cars c where c.trip_id = t.id), '[]'::jsonb),
    'waiting', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'location_note', p.location_note) order by p.created_at)
      from passengers p where p.trip_id = t.id and p.car_id is null), '[]'::jsonb)
  );
end $$;

create or replace function add_car(p_slug text, p_driver text, p_seats int, p_departure text, p_contact text)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug);
begin
  if p_seats is null or p_seats < 1 or p_seats > 20 then raise exception 'Seats must be between 1 and 20'; end if;
  insert into cars (trip_id, driver_name, seats_total, departure_note, contact_note)
  values (v_trip, _clean(p_driver, 60, true), p_seats, _clean(p_departure, 200, false), _clean(p_contact, 200, false));
end $$;

create or replace function update_car(p_slug text, p_car_id uuid, p_driver text, p_seats int, p_departure text, p_contact text)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug); v_taken int;
begin
  if p_seats is null or p_seats < 1 or p_seats > 20 then raise exception 'Seats must be between 1 and 20'; end if;
  perform 1 from cars where id = p_car_id and trip_id = v_trip for update;
  if not found then raise exception 'Car not found'; end if;
  select count(*) into v_taken from passengers where car_id = p_car_id;
  if p_seats < v_taken then raise exception 'This car already has % riders. Move someone out first.', v_taken; end if;
  update cars set driver_name = _clean(p_driver, 60, true), seats_total = p_seats,
    departure_note = _clean(p_departure, 200, false), contact_note = _clean(p_contact, 200, false)
  where id = p_car_id;
end $$;

create or replace function delete_car(p_slug text, p_car_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug);
begin
  delete from cars where id = p_car_id and trip_id = v_trip;
end $$;

-- p_car_id null = waiting list. Seat check is atomic: the car row is locked while counting.
create or replace function add_passenger(p_slug text, p_name text, p_location text, p_car_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug); v_seats int; v_taken int;
begin
  if p_car_id is not null then
    select seats_total into v_seats from cars where id = p_car_id and trip_id = v_trip for update;
    if not found then raise exception 'Car not found'; end if;
    select count(*) into v_taken from passengers where car_id = p_car_id;
    if v_taken >= v_seats then raise exception 'This car is full'; end if;
  end if;
  insert into passengers (trip_id, car_id, name, location_note)
  values (v_trip, p_car_id, _clean(p_name, 60, true), _clean(p_location, 200, false));
end $$;

create or replace function update_passenger(p_slug text, p_id uuid, p_name text, p_location text)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug);
begin
  update passengers set name = _clean(p_name, 60, true), location_note = _clean(p_location, 200, false)
  where id = p_id and trip_id = v_trip;
end $$;

create or replace function move_passenger(p_slug text, p_id uuid, p_car_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug); v_seats int; v_taken int;
begin
  if p_car_id is not null then
    select seats_total into v_seats from cars where id = p_car_id and trip_id = v_trip for update;
    if not found then raise exception 'Car not found'; end if;
    select count(*) into v_taken from passengers where car_id = p_car_id and id <> p_id;
    if v_taken >= v_seats then raise exception 'This car is full'; end if;
  end if;
  update passengers set car_id = p_car_id where id = p_id and trip_id = v_trip;
end $$;

create or replace function delete_passenger(p_slug text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_trip uuid := _trip_id(p_slug);
begin
  delete from passengers where id = p_id and trip_id = v_trip;
end $$;

grant execute on function
  create_trip(text, date, text, text), get_trip(text),
  add_car(text, text, int, text, text), update_car(text, uuid, text, int, text, text), delete_car(text, uuid),
  add_passenger(text, text, text, uuid), update_passenger(text, uuid, text, text),
  move_passenger(text, uuid, uuid), delete_passenger(text, uuid)
to anon, authenticated;
