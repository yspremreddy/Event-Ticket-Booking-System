import { useId } from 'react'
import type { TicketEvent } from '../api/types'
import { CATEGORY_STYLES } from '../lib/categories'
import { cn } from '../lib/cn'
import { bookability } from '../lib/events'
import { formatDateTime, formatPrice, formatSeats } from '../lib/format'
import { Button } from './ui'

const LOW_STOCK = 10

const dayFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric' })
const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'short' })

function seatsLabel(seats: number): string {
  if (seats === 0) return 'No seats left'
  return `${formatSeats(seats)} left`
}

interface EventCardProps {
  event: TicketEvent
  onBook: (event: TicketEvent) => void
  now?: Date
}

/** An event rendered as a ticket: colourful header, perforation, stub with price and Book. */
export function EventCard({ event, onBook, now }: EventCardProps) {
  const titleId = useId()
  const style = CATEGORY_STYLES[event.category]
  const { canBook, reason } = bookability(event, now)
  const startsAt = new Date(event.starts_at)
  const lowStock = event.seats_available > 0 && event.seats_available <= LOW_STOCK

  return (
    <article
      aria-labelledby={titleId}
      className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-900/5 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-ink-900/10"
    >
      <div className={cn('relative bg-gradient-to-br p-5 text-white', style.gradient)}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur">
              <span aria-hidden="true">{style.emoji} </span>
              {style.label}
            </span>
            {lowStock && (
              <span className="rounded-full bg-ink-950/80 px-2.5 py-1 text-xs font-bold text-sun-400">
                Only {event.seats_available} left
              </span>
            )}
          </div>
          <div className="rounded-2xl bg-white/95 px-3 py-1.5 text-center text-ink-950 shadow" aria-hidden="true">
            <div className="font-display text-2xl leading-none font-extrabold">{dayFormatter.format(startsAt)}</div>
            <div className="text-[0.65rem] font-bold tracking-widest uppercase">{monthFormatter.format(startsAt)}</div>
          </div>
        </div>
        <h3 id={titleId} className="mt-6 line-clamp-2 text-2xl leading-tight font-extrabold drop-shadow-sm">
          {event.name}
        </h3>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-5 pt-4 pb-5 text-sm text-stone-600">
        <p className="flex items-center gap-2">
          <span aria-hidden="true">📍</span>
          <span>{event.venue}</span>
        </p>
        <p className="flex items-center gap-2">
          <span aria-hidden="true">🗓️</span>
          <time dateTime={event.starts_at}>{formatDateTime(event.starts_at)}</time>
        </p>
        <p className="font-mono text-xs tracking-wider text-stone-400">{event.code}</p>
      </div>

      {/* Perforated tear line with side notches, like a real ticket stub. */}
      <div className="relative" aria-hidden="true">
        <div className="absolute -top-3 -left-3 size-6 rounded-full bg-stone-50 ring-1 ring-ink-900/5" />
        <div className="absolute -top-3 -right-3 size-6 rounded-full bg-stone-50 ring-1 ring-ink-900/5" />
        <div className="mx-5 border-t-2 border-dashed border-stone-200" />
      </div>

      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="font-display text-xl font-extrabold text-ink-950">{formatPrice(event.price)}</p>
          <p className={cn('text-xs', event.seats_available === 0 ? 'text-rose-600' : 'text-stone-500')}>
            {seatsLabel(event.seats_available)}
          </p>
        </div>
        <Button
          onClick={() => onBook(event)}
          disabled={!canBook}
          variant={canBook ? 'primary' : 'secondary'}
          className="min-w-24"
        >
          {reason === 'sold_out' ? 'Sold out' : reason === 'started' ? 'Started' : 'Book'}
        </Button>
      </div>
    </article>
  )
}
