import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS } from '../api/types'
import { hasActiveFilters, toSearchParams } from './filters'

describe('hasActiveFilters', () => {
  it('is false for empty filters, including whitespace-only text', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: '   ' })).toBe(false)
  })

  it('is true when any filter is set', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, category: 'sports' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, maxPrice: '50' })).toBe(true)
  })
})

describe('toSearchParams', () => {
  it('omits unset filters and trims text', () => {
    const params = toSearchParams({ ...EMPTY_FILTERS, q: '  rock ', category: 'concert' })

    expect(params.toString()).toBe('q=rock&category=concert')
  })

  it('maps prices to min_price / max_price', () => {
    const params = toSearchParams({ ...EMPTY_FILTERS, minPrice: '10', maxPrice: '99.5' })

    expect(Object.fromEntries(params)).toEqual({ min_price: '10', max_price: '99.5' })
  })

  it('expands a local date range to the start of the first day and end of the last day', () => {
    const params = toSearchParams({ ...EMPTY_FILTERS, dateFrom: '2027-03-01', dateTo: '2027-03-02' })

    expect(params.get('date_from')).toBe('2027-03-01T00:00:00.000Z')
    expect(params.get('date_to')).toBe('2027-03-02T23:59:59.999Z')
  })
})
