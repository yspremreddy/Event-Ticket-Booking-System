import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { anEvent } from '../test/fixtures'
import { server } from '../test/server'
import { api } from './endpoints'
import { EMPTY_FILTERS } from './types'

describe('api.events.find', () => {
  it('lists upcoming events when no filter is active', async () => {
    const events = [anEvent()]
    server.use(http.get('*/api/events', () => HttpResponse.json(events)))

    await expect(api.events.find(EMPTY_FILTERS)).resolves.toEqual(events)
  })

  it('searches with query params when filters are active', async () => {
    let query = ''
    server.use(
      http.get('*/api/events/search', ({ request }) => {
        query = new URL(request.url).search
        return HttpResponse.json([])
      }),
    )

    await api.events.find({ ...EMPTY_FILTERS, q: 'jazz', category: 'concert' })

    expect(query).toBe('?q=jazz&category=concert')
  })
})

describe('api.bookings', () => {
  it('books tickets with the ticket count in the body', async () => {
    let body: unknown
    server.use(
      http.post('*/api/events/5/book', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ id: 1 }, { status: 201 })
      }),
    )

    await api.bookings.book(5, 3)

    expect(body).toEqual({ tickets: 3 })
  })
})
