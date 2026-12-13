import { type FormEvent, useState } from 'react'
import { api } from '../api/endpoints'
import type { Booking, TicketEvent } from '../api/types'
import { maxTicketsFor } from '../lib/events'
import { errorMessage } from '../lib/errors'
import { formatDateTime, formatPrice } from '../lib/format'
import { Modal } from './Modal'
import { Alert, Button } from './ui'

interface BookingDialogProps {
  event: TicketEvent
  onClose: () => void
  onBooked: (booking: Booking) => void
  /** Called when the API rejected the booking, so the caller can refresh stale seat counts. */
  onFailed?: () => void
}

const stepButton =
  'flex size-11 items-center justify-center rounded-full bg-stone-100 text-xl font-bold text-ink-900 transition hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-40'

export function BookingDialog({ event, onClose, onBooked, onFailed }: BookingDialogProps) {
  const max = maxTicketsFor(event)
  const [ticketsText, setTicketsText] = useState('1')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const tickets = Number(ticketsText)
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= max
  const step = (delta: number) => setTicketsText(String(Math.min(max, Math.max(1, (valid ? tickets : 1) + delta))))

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      onBooked(await api.bookings.book(event.id, tickets))
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
      onFailed?.()
    }
  }

  return (
    <Modal
      title={`Book ${event.name}`}
      onClose={onClose}
      description={
        <>
          {event.venue} · {formatDateTime(event.starts_at)}
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}

        <div className="flex items-center justify-between gap-4 rounded-2xl bg-stone-50 p-4">
          <div>
            <label htmlFor="ticket-count" className="block font-semibold text-ink-900">
              Tickets
            </label>
            <p className="text-sm text-stone-500">
              {formatPrice(event.price)} each · {event.seats_available} available
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={stepButton}
              aria-label="Fewer tickets"
              onClick={() => step(-1)}
              disabled={!valid || tickets <= 1}
            >
              −
            </button>
            <input
              id="ticket-count"
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={ticketsText}
              onChange={(e) => setTicketsText(e.target.value)}
              aria-invalid={!valid || undefined}
              aria-describedby={valid ? undefined : 'ticket-count-error'}
              className="w-16 rounded-xl border border-stone-300 bg-white py-2 text-center font-display text-xl font-bold outline-none focus:border-flare-500 focus:ring-4 focus:ring-flare-500/15"
            />
            <button
              type="button"
              className={stepButton}
              aria-label="More tickets"
              onClick={() => step(1)}
              disabled={valid && tickets >= max}
            >
              +
            </button>
          </div>
        </div>
        {!valid && (
          <p id="ticket-count-error" className="-mt-3 text-sm text-rose-600">
            Choose between 1 and {max} tickets.
          </p>
        )}

        <div className="flex items-baseline justify-between border-t border-dashed border-stone-200 pt-4">
          <span className="text-stone-600">Total</span>
          <span data-testid="total" className="font-display text-3xl font-extrabold text-ink-950">
            {formatPrice(valid ? event.price * tickets : 0)}
          </span>
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy} disabled={!valid}>
            Confirm booking
          </Button>
        </div>
      </form>
    </Modal>
  )
}
