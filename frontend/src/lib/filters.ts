import type { EventFilters } from '../api/types'

export function hasActiveFilters(filters: EventFilters): boolean {
  return Object.values(filters).some((value) => value.trim() !== '')
}

/** Local calendar day boundaries as UTC instants, so "1 March" means 1 March where the user is. */
function startOfLocalDay(date: string): string {
  return new Date(`${date}T00:00:00`).toISOString()
}

function endOfLocalDay(date: string): string {
  return new Date(`${date}T23:59:59.999`).toISOString()
}

/** Build the query string for GET /api/events/search, leaving out anything unset. */
export function toSearchParams(filters: EventFilters): URLSearchParams {
  const params = new URLSearchParams()
  const set = (key: string, value: string) => {
    if (value.trim() !== '') params.set(key, value.trim())
  }
  set('q', filters.q)
  set('category', filters.category)
  if (filters.dateFrom) params.set('date_from', startOfLocalDay(filters.dateFrom))
  if (filters.dateTo) params.set('date_to', endOfLocalDay(filters.dateTo))
  set('min_price', filters.minPrice)
  set('max_price', filters.maxPrice)
  return params
}
