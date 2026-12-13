/** Shapes returned by the FastAPI backend (see backend/app/schemas). */

export type Role = 'user' | 'admin'
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre'
export type BookingStatus = 'confirmed' | 'cancelled'

export const EVENT_CATEGORIES: readonly EventCategory[] = ['concert', 'conference', 'sports', 'theatre']

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user: User
}

export interface TicketEvent {
  id: number
  code: string
  name: string
  venue: string
  category: EventCategory
  /** ISO-8601 instant in UTC, e.g. "2027-03-01T14:00:00Z" */
  starts_at: string
  price: number
  seats_available: number
}

export type EventInput = Omit<TicketEvent, 'id'>

export interface Booking {
  id: number
  tickets: number
  unit_price: number
  total_price: number
  status: BookingStatus
  booked_at: string
  cancelled_at: string | null
  can_cancel: boolean
  event: Pick<TicketEvent, 'id' | 'code' | 'name' | 'venue' | 'category' | 'starts_at'>
}

/** Filters as the user types them in the UI (all strings, empty = unset). */
export interface EventFilters {
  q: string
  category: EventCategory | ''
  /** yyyy-mm-dd from <input type="date">, interpreted in the user's timezone */
  dateFrom: string
  dateTo: string
  minPrice: string
  maxPrice: string
}

export const EMPTY_FILTERS: EventFilters = { q: '', category: '', dateFrom: '', dateTo: '', minPrice: '', maxPrice: '' }
