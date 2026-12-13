import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { TicketEvent } from '../api/types'
import { aUser, anEvent } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

function serveEvents(events: TicketEvent[]) {
  server.use(http.get('*/api/events', () => HttpResponse.json(events)))
}

/** Records each /search query string and answers with `results`. */
function recordSearches(results: TicketEvent[] = []) {
  const queries: URLSearchParams[] = []
  server.use(
    http.get('*/api/events/search', ({ request }) => {
      queries.push(new URL(request.url).searchParams)
      return HttpResponse.json(results)
    }),
  )
  return queries
}

const card = (name: string) => screen.getByRole('article', { name })

describe('listing', () => {
  it('shows each upcoming event as a card', async () => {
    serveEvents([
      anEvent({
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'concert',
        starts_at: '2099-03-01T14:00:00Z',
        price: 49.99,
        seats_available: 120,
      }),
      anEvent({ name: 'PyCon India', venue: 'Convention Centre', category: 'conference' }),
    ])
    renderApp('/events', { user: aUser() })

    const rock = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(rock).getByText('City Arena')).toBeInTheDocument()
    expect(within(rock).getByText('Sun, 1 Mar 2099, 2:00 pm')).toBeInTheDocument()
    expect(within(rock).getByText('₹49.99')).toBeInTheDocument()
    expect(within(rock).getByText('120 seats left')).toBeInTheDocument()
    expect(within(rock).getByText('Concert')).toBeInTheDocument()
    expect(card('PyCon India')).toBeInTheDocument()
  })

  it('highlights events that are nearly sold out', async () => {
    serveEvents([anEvent({ name: 'Tiny Gig', seats_available: 3 })])
    renderApp('/events', { user: aUser() })

    expect(
      within(await screen.findByRole('article', { name: 'Tiny Gig' })).getByText('Only 3 left'),
    ).toBeInTheDocument()
  })

  it('shows an empty state when nothing is scheduled', async () => {
    serveEvents([])
    renderApp('/events', { user: aUser() })

    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument()
  })

  it('shows an error with a retry button when loading fails', async () => {
    server.use(http.get('*/api/events', () => HttpResponse.error()))
    const { user } = renderApp('/events', { user: aUser() })

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server")
    serveEvents([anEvent({ name: 'Back Online' })])
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('article', { name: 'Back Online' })).toBeInTheDocument()
  })
})

describe('Book button', () => {
  it('is enabled for an upcoming event with seats', async () => {
    serveEvents([anEvent({ name: 'Rock Night', seats_available: 5 })])
    renderApp('/events', { user: aUser() })

    const rock = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(rock).getByRole('button', { name: 'Book' })).toBeEnabled()
  })

  it('is disabled and labelled when the event is sold out', async () => {
    serveEvents([anEvent({ name: 'Rock Night', seats_available: 0 })])
    renderApp('/events', { user: aUser() })

    const rock = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(rock).getByRole('button', { name: 'Sold out' })).toBeDisabled()
  })

  it('is disabled and labelled when the event has started', async () => {
    serveEvents([anEvent({ name: 'Rock Night', starts_at: '2020-01-01T10:00:00Z', seats_available: 5 })])
    renderApp('/events', { user: aUser() })

    const rock = await screen.findByRole('article', { name: 'Rock Night' })
    expect(within(rock).getByRole('button', { name: 'Started' })).toBeDisabled()
  })
})

describe('search and filters', () => {
  it('searches by text as the user types', async () => {
    serveEvents([anEvent({ name: 'Rock Night' })])
    const queries = recordSearches([anEvent({ name: 'Jazz Evening' })])
    const { user } = renderApp('/events', { user: aUser() })
    await screen.findByRole('article', { name: 'Rock Night' })

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'jazz')

    expect(await screen.findByRole('article', { name: 'Jazz Evening' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Rock Night' })).not.toBeInTheDocument()
    expect(queries.at(-1)?.get('q')).toBe('jazz')
    expect(queries.length).toBeLessThan(4) // debounced, not one request per keystroke
  })

  it('filters by category with toggle chips', async () => {
    serveEvents([])
    const queries = recordSearches([])
    const { user } = renderApp('/events', { user: aUser() })
    const sports = await screen.findByRole('button', { name: 'Sports' })

    await user.click(sports)

    expect(sports).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(queries.at(-1)?.get('category')).toBe('sports'))
  })

  it('filters by date and price range', async () => {
    serveEvents([])
    const queries = recordSearches([])
    const { user } = renderApp('/events', { user: aUser() })
    await screen.findByText('No upcoming events yet')

    await user.click(screen.getByRole('button', { name: /more filters/i }))
    await user.type(screen.getByLabelText('From date'), '2099-03-01')
    await user.type(screen.getByLabelText('Max price'), '100')

    await waitFor(() => {
      const last = queries.at(-1)
      expect(last?.get('date_from')).toBe('2099-03-01T00:00:00.000Z')
      expect(last?.get('max_price')).toBe('100')
    })
  })

  it('says when nothing matches and can clear the filters', async () => {
    serveEvents([anEvent({ name: 'Rock Night' })])
    recordSearches([])
    const { user } = renderApp('/events', { user: aUser() })
    await screen.findByRole('article', { name: 'Rock Night' })

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'ballet')
    expect(await screen.findByText('No events match your filters')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search events' })).toHaveValue('')
  })
})
