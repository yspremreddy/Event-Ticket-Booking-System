import { describe, expect, it } from 'vitest'
import { anEvent } from '../test/fixtures'
import { bookability, maxTicketsFor } from './events'

const NOW = new Date('2027-01-01T12:00:00Z')

describe('bookability', () => {
  it('allows booking an upcoming event with seats left', () => {
    expect(bookability(anEvent({ starts_at: '2027-02-01T18:00:00Z', seats_available: 5 }), NOW)).toEqual({
      canBook: true,
      reason: null,
    })
  })

  it('blocks a sold-out event', () => {
    expect(bookability(anEvent({ seats_available: 0 }), NOW)).toEqual({ canBook: false, reason: 'sold_out' })
  })

  it('blocks an event that has started', () => {
    expect(bookability(anEvent({ starts_at: '2027-01-01T12:00:00Z' }), NOW)).toEqual({
      canBook: false,
      reason: 'started',
    })
  })

  it('reports "started" before "sold out" when both apply', () => {
    const event = anEvent({ starts_at: '2026-12-31T12:00:00Z', seats_available: 0 })
    expect(bookability(event, NOW).reason).toBe('started')
  })
})

describe('maxTicketsFor', () => {
  it('is the number of seats left', () => {
    expect(maxTicketsFor(anEvent({ seats_available: 7 }))).toBe(7)
  })

  it('is capped at the per-booking limit the API enforces', () => {
    expect(maxTicketsFor(anEvent({ seats_available: 5000 }))).toBe(1000)
  })
})
