import { describe, expect, it } from 'vitest'
import { formatDateTime, formatPrice, formatSeats, fromDateTimeLocal, toDateTimeLocal } from './format'

// vite.config.ts sets TZ=UTC for tests, so these outputs are deterministic.

describe('formatPrice', () => {
  it('formats rupees with two decimals', () => {
    expect(formatPrice(49.99)).toBe('₹49.99')
    expect(formatPrice(1200)).toBe('₹1,200.00')
  })

  it('shows zero as Free', () => {
    expect(formatPrice(0)).toBe('Free')
  })
})

describe('formatDateTime', () => {
  it('renders a readable local date and time', () => {
    expect(formatDateTime('2027-03-01T14:00:00Z')).toBe('Mon, 1 Mar 2027, 2:00 pm')
  })
})

describe('datetime-local conversion', () => {
  it('turns an API instant into a datetime-local value in local time', () => {
    expect(toDateTimeLocal('2027-03-01T14:05:00Z')).toBe('2027-03-01T14:05')
  })

  it('turns a datetime-local value back into a UTC ISO instant', () => {
    expect(fromDateTimeLocal('2027-03-01T14:05')).toBe('2027-03-01T14:05:00.000Z')
  })
})

describe('formatSeats', () => {
  it('pluralises and groups digits', () => {
    expect(formatSeats(1)).toBe('1 seat')
    expect(formatSeats(0)).toBe('0 seats')
    expect(formatSeats(2500)).toBe('2,500 seats')
  })
})
