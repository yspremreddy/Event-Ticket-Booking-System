import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { TicketEvent } from '../api/types'
import { aUser, anEvent } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

const admin = aUser({ role: 'admin', full_name: 'Admin User' })

function serveEvents(events: TicketEvent[]) {
  let current = events
  server.use(http.get('*/api/events', () => HttpResponse.json(current)))
  return (next: TicketEvent[]) => {
    current = next
  }
}

async function openAdmin(events: TicketEvent[]) {
  const replace = serveEvents(events)
  const view = renderApp('/admin/events', { user: admin })
  await screen.findByRole('heading', { name: 'Manage events' })
  return { ...view, replace }
}

const row = (name: string) => screen.getByRole('article', { name })

describe('event list', () => {
  it('shows every upcoming event with its admin actions', async () => {
    await openAdmin([anEvent({ name: 'Rock Night', code: 'ROCK-1', seats_available: 40, price: 49.99 })])

    const rock = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(rock).getByText('ROCK-1')).toBeInTheDocument()
    expect(within(rock).getByText('40 seats')).toBeInTheDocument()
    expect(within(rock).getByText('₹49.99')).toBeInTheDocument()
    for (const action of ['Edit', 'Add seats', 'Delete']) {
      expect(within(rock).getByRole('button', { name: action })).toBeInTheDocument()
    }
  })

  it('says "1 seat" for a single remaining seat', async () => {
    await openAdmin([anEvent({ name: 'Last One', seats_available: 1 })])

    expect(
      await within(await screen.findByRole('article', { name: 'Last One' })).findByText('1 seat'),
    ).toBeInTheDocument()
  })

  it('summarises the catalogue at a glance', async () => {
    await openAdmin([
      anEvent({ name: 'A', seats_available: 40 }),
      anEvent({ name: 'B', seats_available: 0 }),
      anEvent({ name: 'C', seats_available: 1 }),
    ])

    const overview = await screen.findByRole('region', { name: 'Overview' })
    const stat = (label: string) => within(overview).getByText(label).parentElement
    expect(stat('Upcoming events')).toHaveTextContent('3')
    expect(stat('Seats on sale')).toHaveTextContent('41')
    expect(stat('Sold out')).toHaveTextContent('1')
  })

  it('has an empty state', async () => {
    await openAdmin([])

    expect(await screen.findByText('No upcoming events')).toBeInTheDocument()
  })
})

describe('creating an event', () => {
  it('submits the form as an API payload and refreshes the list', async () => {
    let payload: unknown
    const { user, replace } = await openAdmin([])
    server.use(
      http.post('*/api/events', async ({ request }) => {
        payload = await request.json()
        const created = anEvent({ name: 'Jazz Evening' })
        replace([created])
        return HttpResponse.json(created, { status: 201 })
      }),
    )

    await user.click(screen.getByRole('button', { name: 'New event' }))
    const form = screen.getByRole('dialog', { name: 'Create event' })
    await user.type(within(form).getByLabelText('Event code'), 'JAZZ-1')
    await user.type(within(form).getByLabelText('Name'), 'Jazz Evening')
    await user.type(within(form).getByLabelText('Venue'), 'Blue Note')
    await user.selectOptions(within(form).getByLabelText('Category'), 'theatre')
    await user.type(within(form).getByLabelText('Starts at'), '2099-06-01T19:30')
    await user.type(within(form).getByLabelText('Ticket price (₹)'), '30')
    await user.type(within(form).getByLabelText('Seats available'), '120')
    await user.click(within(form).getByRole('button', { name: 'Create event' }))

    expect(await screen.findByText('Event created')).toBeInTheDocument()
    expect(payload).toEqual({
      code: 'JAZZ-1',
      name: 'Jazz Evening',
      venue: 'Blue Note',
      category: 'theatre',
      starts_at: '2099-06-01T19:30:00.000Z',
      price: 30,
      seats_available: 120,
    })
    expect(await screen.findByRole('article', { name: 'Jazz Evening' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a duplicate-code conflict', async () => {
    const { user } = await openAdmin([])
    server.use(
      http.post('*/api/events', () =>
        HttpResponse.json(
          { detail: "An event with code 'JAZZ-1' already exists", code: 'EVENT_CODE_EXISTS' },
          { status: 409 },
        ),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'New event' }))
    const form = screen.getByRole('dialog', { name: 'Create event' })
    await user.type(within(form).getByLabelText('Event code'), 'JAZZ-1')
    await user.type(within(form).getByLabelText('Name'), 'Jazz')
    await user.type(within(form).getByLabelText('Venue'), 'Club')
    await user.type(within(form).getByLabelText('Starts at'), '2099-06-01T19:30')
    await user.type(within(form).getByLabelText('Ticket price (₹)'), '30')
    await user.type(within(form).getByLabelText('Seats available'), '10')
    await user.click(within(form).getByRole('button', { name: 'Create event' }))

    expect(await within(form).findByRole('alert')).toHaveTextContent("An event with code 'JAZZ-1' already exists")
  })

  it('shows API validation errors next to the fields', async () => {
    const { user } = await openAdmin([])
    server.use(
      http.post('*/api/events', () =>
        HttpResponse.json(
          {
            detail: 'Request validation failed',
            code: 'VALIDATION_ERROR',
            errors: [
              { loc: ['body', 'price'], msg: 'Decimal input should have no more than 2 decimal places', type: 'x' },
            ],
          },
          { status: 422 },
        ),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'New event' }))
    const form = screen.getByRole('dialog', { name: 'Create event' })
    await user.type(within(form).getByLabelText('Event code'), 'JAZZ-1')
    await user.type(within(form).getByLabelText('Name'), 'Jazz')
    await user.type(within(form).getByLabelText('Venue'), 'Club')
    await user.type(within(form).getByLabelText('Starts at'), '2099-06-01T19:30')
    await user.type(within(form).getByLabelText('Ticket price (₹)'), '10.999')
    await user.type(within(form).getByLabelText('Seats available'), '10')
    await user.click(within(form).getByRole('button', { name: 'Create event' }))

    expect(await within(form).findByText('Decimal input should have no more than 2 decimal places')).toBeInTheDocument()
    expect(within(form).getByLabelText('Ticket price (₹)')).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('editing an event', () => {
  it('pre-fills the form and sends only the changed fields', async () => {
    const event = anEvent({
      id: 9,
      name: 'Rock Night',
      code: 'ROCK-1',
      price: 49.99,
      starts_at: '2099-03-01T14:00:00Z',
    })
    let payload: unknown
    const { user, replace } = await openAdmin([event])
    server.use(
      http.put('*/api/events/9', async ({ request }) => {
        payload = await request.json()
        const updated = { ...event, price: 55 }
        replace([updated])
        return HttpResponse.json(updated)
      }),
    )

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Edit' }),
    )
    const form = screen.getByRole('dialog', { name: 'Edit Rock Night' })
    expect(within(form).getByLabelText('Event code')).toHaveValue('ROCK-1')
    expect(within(form).getByLabelText('Starts at')).toHaveValue('2099-03-01T14:00')
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled()

    const price = within(form).getByLabelText('Ticket price (₹)')
    await user.clear(price)
    await user.type(price, '55')
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Event updated')).toBeInTheDocument()
    expect(payload).toEqual({ price: 55 })
    expect(await within(row('Rock Night')).findByText('₹55.00')).toBeInTheDocument()
  })
})

describe('adding seats', () => {
  it('adds the requested number of seats', async () => {
    const event = anEvent({ id: 9, name: 'Rock Night', seats_available: 40 })
    let payload: unknown
    const { user, replace } = await openAdmin([event])
    server.use(
      http.post('*/api/events/9/add-seats', async ({ request }) => {
        payload = await request.json()
        const updated = { ...event, seats_available: 90 }
        replace([updated])
        return HttpResponse.json(updated)
      }),
    )

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Add seats' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Add seats to Rock Night' })
    const confirm = within(dialog).getByRole('button', { name: 'Add seats' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Seats to add'), '50')
    await user.click(confirm)

    expect(await screen.findByText('Added 50 seats to Rock Night')).toBeInTheDocument()
    expect(payload).toEqual({ seats: 50 })
    expect(await within(row('Rock Night')).findByText('90 seats')).toBeInTheDocument()
  })
})

describe('deleting an event', () => {
  it('deletes after confirmation', async () => {
    const event = anEvent({ id: 9, name: 'Rock Night' })
    const { user, replace } = await openAdmin([event])
    server.use(
      http.delete('*/api/events/9', () => {
        replace([])
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Delete' }),
    )
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete Rock Night?' })).getByRole('button', { name: 'Delete event' }),
    )

    expect(await screen.findByText('Event deleted')).toBeInTheDocument()
    expect(await screen.findByText('No upcoming events')).toBeInTheDocument()
  })

  it('explains when an event with bookings cannot be deleted', async () => {
    const { user } = await openAdmin([anEvent({ id: 9, name: 'Rock Night' })])
    server.use(
      http.delete('*/api/events/9', () =>
        HttpResponse.json(
          {
            detail: 'This event has confirmed bookings; they must be cancelled before it can be deleted',
            code: 'EVENT_HAS_BOOKINGS',
          },
          { status: 409 },
        ),
      ),
    )

    await user.click(
      within(await screen.findByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Delete' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Delete Rock Night?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete event' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('confirmed bookings')
  })
})
