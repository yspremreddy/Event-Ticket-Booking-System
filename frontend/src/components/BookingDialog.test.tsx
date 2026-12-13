import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { TicketEvent } from '../api/types'
import { aBooking, aUser, anEvent } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

/** Serve `event` from the list endpoint; `after` replaces it once booking succeeds. */
function serveEvent(event: TicketEvent) {
  let current = event
  server.use(http.get('*/api/events', () => HttpResponse.json([current])))
  return (next: TicketEvent) => {
    current = next
  }
}

async function openDialog(event: TicketEvent) {
  const view = renderApp('/events', { user: aUser() })
  const card = await screen.findByRole('article', { name: event.name })
  await view.user.click(within(card).getByRole('button', { name: 'Book' }))
  return { ...view, dialog: screen.getByRole('dialog', { name: `Book ${event.name}` }) }
}

describe('booking dialog', () => {
  it('starts at one ticket and shows the total', async () => {
    const event = anEvent({ name: 'Rock Night', price: 49.99, seats_available: 5 })
    serveEvent(event)
    const { dialog } = await openDialog(event)

    expect(within(dialog).getByRole('spinbutton', { name: 'Tickets' })).toHaveValue(1)
    expect(within(dialog).getByText('₹49.99', { selector: '[data-testid="total"]' })).toBeInTheDocument()
  })

  it('steps between 1 and the seats available, updating the total', async () => {
    const event = anEvent({ name: 'Rock Night', price: 10, seats_available: 3 })
    serveEvent(event)
    const { user, dialog } = await openDialog(event)
    const fewer = within(dialog).getByRole('button', { name: 'Fewer tickets' })
    const more = within(dialog).getByRole('button', { name: 'More tickets' })

    expect(fewer).toBeDisabled()
    await user.click(more)
    await user.click(more)

    expect(within(dialog).getByRole('spinbutton', { name: 'Tickets' })).toHaveValue(3)
    expect(more).toBeDisabled()
    expect(within(dialog).getByTestId('total')).toHaveTextContent('₹30.00')
  })

  it('blocks a typed ticket count outside the allowed range', async () => {
    const event = anEvent({ name: 'Rock Night', seats_available: 4 })
    serveEvent(event)
    const { user, dialog } = await openDialog(event)
    const input = within(dialog).getByRole('spinbutton', { name: 'Tickets' })

    await user.clear(input)
    await user.type(input, '9')

    expect(within(dialog).getByText('Choose between 1 and 4 tickets.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /confirm booking/i })).toBeDisabled()
  })

  it('books the chosen tickets, confirms with a toast and refreshes seats', async () => {
    const event = anEvent({ id: 7, name: 'Rock Night', price: 20, seats_available: 10 })
    const replaceEvent = serveEvent(event)
    let body: unknown
    server.use(
      http.post('*/api/events/7/book', async ({ request }) => {
        body = await request.json()
        replaceEvent({ ...event, seats_available: 8 })
        return HttpResponse.json(aBooking({ tickets: 2 }), { status: 201 })
      }),
    )
    const { user, dialog } = await openDialog(event)

    await user.click(within(dialog).getByRole('button', { name: 'More tickets' }))
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }))

    expect(body).toEqual({ tickets: 2 })
    expect(await screen.findByText('Booked 2 tickets for Rock Night')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('8 seats left')).toBeInTheDocument()
  })

  it('shows the API error inside the dialog', async () => {
    const event = anEvent({ id: 7, name: 'Rock Night', seats_available: 10 })
    serveEvent(event)
    server.use(
      http.post('*/api/events/7/book', () =>
        HttpResponse.json({ detail: 'Only 1 seats left for this event', code: 'NOT_ENOUGH_SEATS' }, { status: 400 }),
      ),
    )
    const { user, dialog } = await openDialog(event)

    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only 1 seats left for this event')
  })

  it('closes with Cancel or Escape without booking', async () => {
    const event = anEvent({ name: 'Rock Night' })
    serveEvent(event)
    const { user, dialog } = await openDialog(event)

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(within(screen.getByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Book' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
