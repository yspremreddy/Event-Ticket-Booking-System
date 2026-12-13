import { useState } from 'react'
import { EVENT_CATEGORIES, type EventCategory, type EventFilters as Filters } from '../api/types'
import { CATEGORY_STYLES } from '../lib/categories'
import { cn } from '../lib/cn'
import { hasActiveFilters } from '../lib/filters'

interface EventFiltersProps {
  filters: Filters
  onChange: (filters: Filters) => void
  onClear: () => void
}

const inputClass =
  'block w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 outline-none focus:border-sun-400 focus:ring-2 focus:ring-sun-400/30 [color-scheme:dark]'

/** Search box, category chips and an expandable panel of date/price filters. */
export function EventFilters({ filters, onChange, onClear }: EventFiltersProps) {
  const [expanded, setExpanded] = useState(
    Boolean(filters.dateFrom || filters.dateTo || filters.minPrice || filters.maxPrice),
  )
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value })
  const toggleCategory = (category: EventCategory) => set('category', filters.category === category ? '' : category)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <span
            className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-white/50"
            aria-hidden="true"
          >
            🔍
          </span>
          <input
            type="search"
            aria-label="Search events"
            placeholder="Search by event or venue…"
            value={filters.q}
            onChange={(e) => set('q', e.target.value)}
            className="block w-full rounded-full border border-white/15 bg-white/10 py-3 pr-4 pl-11 text-white outline-none placeholder:text-white/50 focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
          />
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="more-filters"
          onClick={() => setExpanded((open) => !open)}
          className="rounded-full px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/10"
        >
          {expanded ? 'Fewer filters' : 'More filters'}
        </button>
      </div>

      <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
        {EVENT_CATEGORIES.map((category) => {
          const active = filters.category === category
          return (
            <button
              key={category}
              type="button"
              aria-pressed={active}
              onClick={() => toggleCategory(category)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition',
                active
                  ? 'bg-white text-ink-950 shadow'
                  : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white',
              )}
            >
              <span aria-hidden="true">{CATEGORY_STYLES[category].emoji} </span>
              {CATEGORY_STYLES[category].label}
            </button>
          )
        })}
        {hasActiveFilters(filters) && (
          <button
            type="button"
            onClick={onClear}
            className="px-3 py-1.5 text-sm font-medium text-sun-400 hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {expanded && (
        <div
          id="more-filters"
          className="grid grid-cols-2 gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 sm:grid-cols-4"
        >
          <label className="text-xs font-medium text-white/70">
            From date
            <input
              type="date"
              className={cn(inputClass, 'mt-1')}
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(e) => set('dateFrom', e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-white/70">
            To date
            <input
              type="date"
              className={cn(inputClass, 'mt-1')}
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(e) => set('dateTo', e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-white/70">
            Min price
            <input
              type="number"
              min={0}
              inputMode="decimal"
              placeholder="₹0"
              className={cn(inputClass, 'mt-1')}
              value={filters.minPrice}
              onChange={(e) => set('minPrice', e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-white/70">
            Max price
            <input
              type="number"
              min={0}
              inputMode="decimal"
              placeholder="Any"
              className={cn(inputClass, 'mt-1')}
              value={filters.maxPrice}
              onChange={(e) => set('maxPrice', e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  )
}
