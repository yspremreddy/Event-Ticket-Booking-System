import { useCallback, useState } from 'react'
import { api } from '../api/endpoints'
import { type Booking, EMPTY_FILTERS, type EventFilters as Filters, type TicketEvent } from '../api/types'
import { useAuth } from '../auth/auth-context'
import { BookingDialog } from '../components/BookingDialog'
import { EventCard } from '../components/EventCard'
import { EventFilters } from '../components/EventFilters'
import { useToast } from '../components/toast-context'
import { EventGridSkeleton } from '../components/EventCardSkeleton'
import { Alert, Button } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { hasActiveFilters } from '../lib/filters'

/** Dashboard: browse, search and filter upcoming events, then book. */
export function EventsPage() {
  const { user } = useAuth()
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const debouncedFilters = useDebouncedValue(filters, 300)
  const [bookingEvent, setBookingEvent] = useState<TicketEvent | null>(null)
  const toast = useToast()

  const loadEvents = useCallback(() => api.events.find(debouncedFilters), [debouncedFilters])
  const events = useAsync(loadEvents)
  const filtering = hasActiveFilters(debouncedFilters)
  const firstName = user?.full_name.split(' ')[0]

  function handleBooked(booking: Booking) {
    const noun = booking.tickets === 1 ? 'ticket' : 'tickets'
    toast.show(`Booked ${booking.tickets} ${noun} for ${bookingEvent?.name}`)
    setBookingEvent(null)
    events.reload()
  }

  return (
    <>
      <section className="relative overflow-hidden bg-ink-950 text-white">
        <div
          className="absolute -top-40 -left-20 size-[30rem] rounded-full bg-flare-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute -right-24 -bottom-48 size-[32rem] rounded-full bg-sun-400/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6">
          <p className="text-sm font-medium text-sun-400">Hey {firstName} 👋</p>
          <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Upcoming events</h1>
          <p className="mt-3 max-w-xl text-white/70">
            Find something worth leaving the house for, then grab your seats before they're gone.
          </p>
          <div className="mt-8">
            <EventFilters filters={filters} onChange={setFilters} onClear={() => setFilters(EMPTY_FILTERS)} />
          </div>
        </div>
      </section>

      <section
        aria-label="Events"
        aria-busy={events.status === 'loading'}
        className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
      >
        {events.status === 'error' && (
          <div className="mb-6 flex flex-col items-start gap-3">
            <Alert>{events.error}</Alert>
            <Button variant="secondary" onClick={events.reload}>
              Try again
            </Button>
          </div>
        )}
        {events.status === 'loading' && !events.data && <EventGridSkeleton label="Finding events" />}
        {events.data && events.data.length === 0 && (
          <div className="rounded-3xl border-2 border-dashed border-stone-300 px-6 py-16 text-center">
            <p className="text-4xl" aria-hidden="true">
              {filtering ? '🔎' : '🎟️'}
            </p>
            <h2 className="mt-3 text-xl font-bold">
              {filtering ? 'No events match your filters' : 'No upcoming events yet'}
            </h2>
            <p className="mt-1 text-stone-500">
              {filtering
                ? 'Try a different search or widen the dates.'
                : 'Check back soon, new shows are added all the time.'}
            </p>
            {filtering && (
              <Button variant="secondary" className="mt-6" onClick={() => setFilters(EMPTY_FILTERS)}>
                Clear filters
              </Button>
            )}
          </div>
        )}
        {events.data && events.data.length > 0 && (
          <>
            <p className="mb-5 text-sm text-stone-500">
              {events.data.length} {events.data.length === 1 ? 'event' : 'events'}
              {filtering ? ' match your filters' : ' coming up'}
            </p>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.data.map((event) => (
                <EventCard key={event.id} event={event} onBook={setBookingEvent} />
              ))}
            </div>
          </>
        )}
      </section>

      {bookingEvent && (
        <BookingDialog
          event={bookingEvent}
          onClose={() => setBookingEvent(null)}
          onBooked={handleBooked}
          onFailed={events.reload}
        />
      )}
    </>
  )
}
