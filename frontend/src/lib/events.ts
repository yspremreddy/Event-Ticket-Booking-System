import type { TicketEvent } from '../api/types'

/** The API rejects bookings larger than this in one request. */
export const MAX_TICKETS_PER_BOOKING = 1000

export type BookabilityReason = 'sold_out' | 'started' | null

export interface Bookability {
  canBook: boolean
  reason: BookabilityReason
}

/** Mirrors the backend rules so the UI can disable "Book" before the user tries. */
export function bookability(event: TicketEvent, now: Date = new Date()): Bookability {
  if (new Date(event.starts_at).getTime() <= now.getTime()) return { canBook: false, reason: 'started' }
  if (event.seats_available <= 0) return { canBook: false, reason: 'sold_out' }
  return { canBook: true, reason: null }
}

export function maxTicketsFor(event: TicketEvent): number {
  return Math.min(event.seats_available, MAX_TICKETS_PER_BOOKING)
}
