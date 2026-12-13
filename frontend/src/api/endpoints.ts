import { hasActiveFilters, toSearchParams } from '../lib/filters'
import { apiRequest } from './client'
import type { Booking, EventFilters, EventInput, TicketEvent, TokenResponse, User } from './types'

/** One function per backend endpoint, grouped by resource. */
export const api = {
  auth: {
    register: (input: { email: string; password: string; full_name: string }) =>
      apiRequest<User>('/api/auth/register', { method: 'POST', body: input }),
    login: (email: string, password: string) =>
      apiRequest<TokenResponse>('/api/auth/login', { method: 'POST', body: { email, password } }),
    me: () => apiRequest<User>('/api/auth/me'),
  },

  events: {
    /** Upcoming events, using the search endpoint only when a filter is set. */
    find: (filters: EventFilters) =>
      hasActiveFilters(filters)
        ? apiRequest<TicketEvent[]>('/api/events/search', { query: toSearchParams(filters) })
        : apiRequest<TicketEvent[]>('/api/events'),
    create: (input: EventInput) => apiRequest<TicketEvent>('/api/events', { method: 'POST', body: input }),
    update: (id: number, changes: Partial<EventInput>) =>
      apiRequest<TicketEvent>(`/api/events/${id}`, { method: 'PUT', body: changes }),
    remove: (id: number) => apiRequest<void>(`/api/events/${id}`, { method: 'DELETE' }),
    addSeats: (id: number, seats: number) =>
      apiRequest<TicketEvent>(`/api/events/${id}/add-seats`, { method: 'POST', body: { seats } }),
  },

  bookings: {
    book: (eventId: number, tickets: number) =>
      apiRequest<Booking>(`/api/events/${eventId}/book`, { method: 'POST', body: { tickets } }),
    mine: () => apiRequest<Booking[]>('/api/bookings/me'),
    cancel: (bookingId: number) => apiRequest<Booking>(`/api/bookings/${bookingId}/cancel`, { method: 'POST' }),
  },
}
