import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Booking } from '../api/types'
import { aBooking, aUser, anEvent } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

function bookingFor(name: string, overrides: Partial<Booking> = {}): Booking {
  const event = anEvent({ name, venue: `${name} Hall`, starts_at: '2099-05-01T18:30:00Z' })
  return aBooking({
    event: {
      id: event.id,
      code: event.code,
      name,
      venue: event.venue,
      category: event.category,
      starts_at: event.starts_at,
    },
    ...overrides,
  })
}

function serveBookings(bookings: Booking[]) {
  let current = bookings
  server.use(http.get('*/api/bookings/me', () => HttpResponse.json(current)))
  return (next: Booking[]) => {
    current = next
  }
}

const bookingCard = (name: string) => screen.getByRole('article', { name })

describe('my bookings', () => {
  it('lists each booking with its details', async () => {
    serveBookings([bookingFor('Rock Night', { tickets: 2, total_price: 99.98, booked_at: '2098-12-01T10:00:00Z' })])
    renderApp('/bookings', { user: aUser() })

    const card = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(card).getByText('Rock Night Hall')).toBeInTheDocument()
    expect(within(card).getByText('Fri, 1 May 2099, 6:30 pm')).toBeInTheDocument()
    expect(within(card).getByText('2 tickets')).toBeInTheDocument()
    expect(within(card).getByText('₹99.98')).toBeInTheDocument()
    expect(within(card).getByText('Confirmed')).toBeInTheDocument()
    expect(within(card).getByText(/booked on 1 Dec 2098/i)).toBeInTheDocument()
  })

  it('groups upcoming bookings apart from past and cancelled ones', async () => {
    serveBookings([
      bookingFor('Rock Night'),
      bookingFor('Old Gig', { can_cancel: false }),
      bookingFor('Changed Mind', { status: 'cancelled', can_cancel: false, cancelled_at: '2098-12-02T10:00:00Z' }),
    ])
    renderApp('/bookings', { user: aUser() })

    const upcoming = await screen.findByRole('region', { name: 'Upcoming' })
    const past = screen.getByRole('region', { name: 'Past & cancelled' })
    expect(within(upcoming).getByRole('article', { name: 'Rock Night' })).toBeInTheDocument()
    expect(within(past).getByRole('article', { name: 'Old Gig' })).toBeInTheDocument()
    expect(within(past).getByRole('article', { name: 'Changed Mind' })).toBeInTheDocument()
    expect(within(bookingCard('Changed Mind')).getByText('Cancelled')).toBeInTheDocument()
  })

  it('offers Cancel only on bookings that can still be cancelled', async () => {
    serveBookings([
      bookingFor('Rock Night', { can_cancel: true }),
      bookingFor('Old Gig', { can_cancel: false }),
      bookingFor('Changed Mind', { status: 'cancelled', can_cancel: false }),
    ])
    renderApp('/bookings', { user: aUser() })

    expect(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', {
        name: 'Cancel booking',
      }),
    ).toBeEnabled()
    expect(within(bookingCard('Old Gig')).queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
    expect(
      within(bookingCard('Changed Mind')).queryByRole('button', { name: 'Cancel booking' }),
    ).not.toBeInTheDocument()
  })

  it('cancels a booking after confirmation', async () => {
    const booking = bookingFor('Rock Night', { id: 42, tickets: 3 })
    const replace = serveBookings([booking])
    let cancelled = false
    server.use(
      http.post('*/api/bookings/42/cancel', () => {
        cancelled = true
        const updated = {
          ...booking,
          status: 'cancelled' as const,
          can_cancel: false,
          cancelled_at: '2098-12-05T10:00:00Z',
        }
        replace([updated])
        return HttpResponse.json(updated)
      }),
    )
    const { user } = renderApp('/bookings', { user: aUser() })

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', {
        name: 'Cancel booking',
      }),
    )
    const confirm = screen.getByRole('dialog', { name: 'Cancel this booking?' })
    expect(within(confirm).getByText(/3 tickets for Rock Night/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Yes, cancel it' }))

    expect(await screen.findByText('Booking cancelled. Your seats are back on sale.')).toBeInTheDocument()
    expect(cancelled).toBe(true)
    // After the reload the booking moves to the "Past & cancelled" group.
    const past = await screen.findByRole('region', { name: 'Past & cancelled' })
    expect(within(within(past).getByRole('article', { name: 'Rock Night' })).getByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the booking when the user backs out', async () => {
    serveBookings([bookingFor('Rock Night', { id: 42 })])
    const { user } = renderApp('/bookings', { user: aUser() })

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', {
        name: 'Cancel booking',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Keep booking' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(bookingCard('Rock Night')).getByText('Confirmed')).toBeInTheDocument()
  })

  it('shows why a cancellation failed', async () => {
    serveBookings([bookingFor('Rock Night', { id: 42 })])
    server.use(
      http.post('*/api/bookings/42/cancel', () =>
        HttpResponse.json(
          {
            detail: 'This event has already started; the booking can no longer be cancelled',
            code: 'EVENT_ALREADY_STARTED',
          },
          { status: 400 },
        ),
      ),
    )
    const { user } = renderApp('/bookings', { user: aUser() })

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', {
        name: 'Cancel booking',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('already started')
  })

  it('has an empty state that points to the events', async () => {
    serveBookings([])
    renderApp('/bookings', { user: aUser() })

    expect(await screen.findByText('No bookings yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/events')
  })

  it('shows an error with retry when loading fails', async () => {
    server.use(http.get('*/api/bookings/me', () => HttpResponse.error()))
    const { user } = renderApp('/bookings', { user: aUser() })

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server")
    serveBookings([bookingFor('Rock Night')])
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument()
  })

  it('lists upcoming bookings by event date, soonest first', async () => {
    const at = (name: string, starts_at: string, booked_at: string) => {
      const booking = bookingFor(name, { booked_at })
      return { ...booking, event: { ...booking.event, starts_at } }
    }
    // The API returns newest booking first; the page should put the soonest event first.
    serveBookings([
      at('Late Show', '2099-09-01T18:00:00Z', '2098-12-03T10:00:00Z'),
      at('Early Show', '2099-02-01T18:00:00Z', '2098-12-02T10:00:00Z'),
      at('Middle Show', '2099-05-01T18:00:00Z', '2098-12-01T10:00:00Z'),
    ])
    renderApp('/bookings', { user: aUser() })

    const upcoming = await screen.findByRole('region', { name: 'Upcoming' })
    const names = within(upcoming)
      .getAllByRole('article')
      .map((card) => within(card).getByRole('heading').textContent)
    expect(names).toEqual(['Early Show', 'Middle Show', 'Late Show'])
  })
})
