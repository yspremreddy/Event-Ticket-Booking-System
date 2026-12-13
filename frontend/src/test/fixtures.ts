import type { Booking, TicketEvent, User } from '../api/types'

let nextId = 1

export function anEvent(overrides: Partial<TicketEvent> = {}): TicketEvent {
  const id = overrides.id ?? nextId++
  return {
    id,
    code: `EVT-${id}`,
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'concert',
    starts_at: '2099-03-01T14:00:00Z',
    price: 49.99,
    seats_available: 100,
    ...overrides,
  }
}

export function aUser(overrides: Partial<User> = {}): User {
  return { id: 1, email: 'ada@example.com', full_name: 'Ada Lovelace', role: 'user', ...overrides }
}

export function aBooking(overrides: Partial<Booking> = {}): Booking {
  const event = anEvent()
  return {
    id: nextId++,
    tickets: 2,
    unit_price: event.price,
    total_price: event.price * 2,
    status: 'confirmed',
    booked_at: '2098-12-01T10:00:00Z',
    cancelled_at: null,
    can_cancel: true,
    event: {
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      starts_at: event.starts_at,
    },
    ...overrides,
  }
}
