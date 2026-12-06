# Plan: Group Carpooling Web App (Revised)

A Caroster-style site for organizing car pooling on friends' trips, hosted on GitHub Pages.

## 1. Core idea and the main constraint

GitHub Pages only serves static files, so it can't store trips by itself. The site will be a static frontend on GitHub Pages, plus a free hosted backend for shared data. I recommend **Supabase** (Postgres, realtime updates, free tier) because the relational model (trip → cars → passengers) fits SQL well. Firebase Firestore would also work.

## 2. User flow

1. **Create trip**: the organizer enters a trip name, date, destination and optional description. The app generates a random, unguessable trip link such as `https://user.github.io/carpool/#/t/k8Xr2mQ9pL`.
2. **Share link**: anyone with the link opens the trip page with no login. Whenever they add something, they type their name.
3. **Add a car (driver)**: name, number of available seats (required), departure location/time note, and an optional contact note.
4. **Join the waiting list (rider)**: name plus a free-text location note (for example "Near Dundrum Luas, can walk to M50").
5. **Book a seat directly**: a rider can tap "Take a seat" on any car with free seats and enter their name and location note. The seat counter updates live ("2 of 4 seats left").
6. **Move people around**: anyone can move a rider between a car and the waiting list, or remove them.
7. **Edit anything**: anyone with the link can edit or delete any car or rider entry.

## 3. Features

**MVP**

- Create a trip and generate a shareable link
- Add, edit and delete cars with a seat count
- Add, edit and remove waiting list entries with name and location note
- Book a seat directly in a car, with seat limits enforced
- Move riders between cars and the waiting list
- Live updates so everyone sees changes without refreshing
- Mobile-first layout, since most people will open the link from WhatsApp
- "Copy link / Share" button using the native share sheet

**Nice to have (later)**

- WhatsApp share button with a prefilled message
- Auto-expire trips some days after the trip date
- Google Maps search link for each location note (no API key needed)
- Light/dark mode
- Organizer/admin controls, per-entry ownership, and extra languages are deliberately out of scope for now

## 4. Access and safety (fully open model)

- **Trip access** is by unguessable ID (at least 10 random characters). Knowing the link is the permission, as in Caroster. Everyone with the link has the same rights.
- **No ownership or tokens**: there is no admin link and no per-entry edit tokens. Anyone can edit or delete anything in the trip.
- **Database rules**: the Supabase anon key will be visible in the site's code, which is normal. Row Level Security blocks direct table access, and all reads and writes go through a few Postgres functions (RPC) that require the trip slug. This stops anyone from listing or scraping all trips, even though people inside a trip can change anything.
- **Race conditions**: booking a seat goes through a single database function that checks capacity atomically, so two people can't take the last seat at once.
- **Mitigating accidents**: since anyone can delete things, I suggest a confirmation dialog on deletes. Optionally a soft-delete or short undo is a cheap extra.
- **Abuse**: input length limits and basic rate limiting. Only a first name and a location note are collected. A short privacy note on the page.

## 5. Data model

- `trips`: id, slug, title, date, destination, description, created\_at, expires\_at
- `cars`: id, trip\_id, driver\_name, seats\_total, departure\_note, contact\_note, created\_at
- `passengers`: id, trip\_id, name, location\_note, car\_id (null means waiting list), created\_at

Seats left are computed as `seats_total - count(passengers where car_id = car.id)`. Reducing a car's seat count below its current riders is blocked by the update function.

## 6. Tech stack

- **Frontend**: Vite + React, TypeScript, Tailwind CSS
- **Routing**: hash-based (`/#/t/:slug`), because GitHub Pages can't handle client-side routes on refresh
- **Backend**: Supabase (Postgres, RLS, RPC functions, Realtime)
- **Hosting/CI**: GitHub Pages with a GitHub Actions workflow that builds on every push to `main`. The Vite `base` is set to the repo name, and the Supabase URL and anon key are injected as build variables.
- **Language**: English only

## 7. Screens

1. **Home**: create-trip form and a short explanation
2. **Trip page**: header with trip details and a share button, car cards showing seat progress and the riders inside (each with a "Take a seat" button), a waiting list section, and "Add car" and "Join waiting list" buttons
3. **Add/Edit modals**: simple forms (name, seats, or location note)

## 8. Milestones

1. **Setup**: repo, Vite app, Supabase project, GitHub Actions deploy (a "hello world" live on Pages)
2. **Database**: tables, RLS policies, RPC functions for create, add, book seat, move and delete
3. **Trip creation and sharing**: working link flow
4. **Cars, seat booking and waiting list**: add, edit, delete, book, move, with seat limits
5. **Realtime and polish**: live updates, mobile UI, empty states, delete confirmations, error handling
6. **Extras**: WhatsApp share, trip expiry
7. **Testing**: two phones on the same trip, a seat-race test (two people booking the last seat), and a check that RLS blocks data scraping

## 9. Risks

- **Supabase free tier pauses inactive projects**. A scheduled GitHub Action ping, or using it before trips, avoids this.
- **Anyone with the link can edit or delete everything**. This matches the open model you chose, so a delete confirmation (and optionally undo) is the main safeguard. If a link leaks to the wrong people, the trip is exposed, so it's worth keeping the link within the friend group.

## 10. Next step

Everything above is settled, so the next step is building: the Vite + React frontend, the Supabase SQL schema with RLS and RPC functions, and the GitHub Pages deploy workflow.
