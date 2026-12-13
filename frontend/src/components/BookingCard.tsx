import { useId } from 'react'
import type { Booking } from '../api/types'
import { CATEGORY_STYLES } from '../lib/categories'
import { cn } from '../lib/cn'
import { formatDate, formatDateTime, formatPrice } from '../lib/format'
import { Button } from './ui'

interface BookingCardProps {
  booking: Booking
  onCancel: (booking: Booking) => void
}

export function BookingCard({ booking, onCancel }: BookingCardProps) {
  const titleId = useId()
  const style = CATEGORY_STYLES[booking.event.category]
  const cancelled = booking.status === 'cancelled'

  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        'flex overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-900/5',
        cancelled && 'opacity-75',
      )}
    >
      <div
        className={cn(
          'w-2 shrink-0 bg-gradient-to-b sm:w-3',
          cancelled ? 'from-stone-300 to-stone-400' : style.gradient,
        )}
        aria-hidden="true"
      />
      <div className="flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-bold',
                cancelled ? 'bg-stone-100 text-stone-600' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
              )}
            >
              {cancelled ? 'Cancelled' : 'Confirmed'}
            </span>
            <span className="text-xs text-stone-400">
              {style.emoji} {style.label} · {booking.event.code}
            </span>
          </div>
          <h3
            id={titleId}
            className={cn(
              'mt-2 truncate text-xl font-extrabold text-ink-950',
              cancelled && 'line-through decoration-2',
            )}
          >
            {booking.event.name}
          </h3>
          <p className="mt-1 text-sm text-stone-600">{booking.event.venue}</p>
          <p className="text-sm text-stone-600">
            <time dateTime={booking.event.starts_at}>{formatDateTime(booking.event.starts_at)}</time>
          </p>
          <p className="mt-2 text-xs text-stone-400">Booked on {formatDate(booking.booked_at)}</p>
        </div>

        <div className="flex items-center justify-between gap-6 border-t border-dashed border-stone-200 pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <div className="sm:text-right">
            <p className="text-sm text-stone-500">
              {booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`}
            </p>
            <p className="font-display text-2xl font-extrabold text-ink-950">{formatPrice(booking.total_price)}</p>
          </div>
          {booking.can_cancel && (
            <Button variant="secondary" onClick={() => onCancel(booking)} className="text-rose-700">
              Cancel booking
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
