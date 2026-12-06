import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
const sb = configured ? createClient(url!, key!) : null

export interface Passenger {
  id: string
  name: string
  location_note: string | null
}
export interface Car {
  id: string
  driver_name: string
  seats_total: number
  departure_note: string | null
  contact_note: string | null
  passengers: Passenger[]
}
export interface TripData {
  trip: { title: string; date: string | null; destination: string | null; description: string | null }
  cars: Car[]
  waiting: Passenger[]
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('Supabase is not configured')
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export const createTrip = (title: string, date: string | null, destination: string, description: string) =>
  rpc<string>('create_trip', { p_title: title, p_date: date, p_destination: destination, p_description: description })

export const getTrip = (slug: string) => rpc<TripData | null>('get_trip', { p_slug: slug })

export interface CarInput {
  driver: string
  seats: number
  departure: string
  contact: string
}
export const addCar = (slug: string, v: CarInput) =>
  rpc<void>('add_car', { p_slug: slug, p_driver: v.driver, p_seats: v.seats, p_departure: v.departure, p_contact: v.contact })
export const updateCar = (slug: string, carId: string, v: CarInput) =>
  rpc<void>('update_car', {
    p_slug: slug, p_car_id: carId, p_driver: v.driver, p_seats: v.seats, p_departure: v.departure, p_contact: v.contact,
  })
export const deleteCar = (slug: string, carId: string) => rpc<void>('delete_car', { p_slug: slug, p_car_id: carId })

export const addPassenger = (slug: string, name: string, location: string, carId: string | null) =>
  rpc<void>('add_passenger', { p_slug: slug, p_name: name, p_location: location, p_car_id: carId })
export const updatePassenger = (slug: string, id: string, name: string, location: string) =>
  rpc<void>('update_passenger', { p_slug: slug, p_id: id, p_name: name, p_location: location })
export const movePassenger = (slug: string, id: string, carId: string | null) =>
  rpc<void>('move_passenger', { p_slug: slug, p_id: id, p_car_id: carId })
export const deletePassenger = (slug: string, id: string) => rpc<void>('delete_passenger', { p_slug: slug, p_id: id })
