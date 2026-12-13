import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/endpoints'
import type { Booking } from '../api/types'
import { BookingCard } from '../components/BookingCard'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useToast } from '../components/toast-context'
import { Alert, Button, PageLoader } from '../components/ui'
import { useAsync } from '../hooks/useAsync'

function BookingSection({
  title,
  bookings,
  onCancel,
}: {
  title: string
  bookings: Booking[]
  onCancel: (b: Booking) => void
}) {
  if (bookings.length === 0) return null
  const headingId = `section-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex items-baseline gap-2">
        <h2 id={headingId} className="text-lg font-bold text-ink-800">
          {title}
        </h2>
        <span className="text-sm text-stone-400">{bookings.length}</span>
      </div>
      {bookings.map((booking) => (
        <BookingCard key={booking.id} booking={booking} onCancel={onCancel} />
      ))}
    </section>
  )
}

export function MyBookingsPage() {
  const loadBookings = useCallback(() => api.bookings.mine(), [])
  const bookings = useAsync(loadBookings)
  const [cancelling, setCancelling] = useState<Booking | null>(null)
  const toast = useToast()

  // The server's can_cancel already encodes "confirmed and not started yet".
  const upcoming = (bookings.data?.filter((b) => b.can_cancel) ?? []).sort(
    (a, b) => Date.parse(a.event.starts_at) - Date.parse(b.event.starts_at),
  )
  const pastOrCancelled = bookings.data?.filter((b) => !b.can_cancel) ?? []

  async function cancelBooking(booking: Booking) {
    await api.bookings.cancel(booking.id)
    setCancelling(null)
    toast.show('Booking cancelled. Your seats are back on sale.')
    bookings.reload()
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-extrabold text-ink-950">My bookings</h1>
      <p className="mt-2 text-stone-600">Your next events first, then everything that's past or cancelled.</p>

      <div className="mt-8 space-y-10">
        {bookings.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <Alert>{bookings.error}</Alert>
            <Button variant="secondary" onClick={bookings.reload}>
              Try again
            </Button>
          </div>
        )}
        {bookings.status === 'loading' && !bookings.data && <PageLoader label="Loading your bookings" />}
        {bookings.data?.length === 0 && (
          <div className="rounded-3xl border-2 border-dashed border-stone-300 px-6 py-16 text-center">
            <p className="text-4xl" aria-hidden="true">
              🎫
            </p>
            <h2 className="mt-3 text-xl font-bold">No bookings yet</h2>
            <p className="mt-1 text-stone-500">Your tickets will show up here once you book something.</p>
            <Link
              to="/events"
              className="mt-6 inline-block rounded-full bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"
            >
              Browse events
            </Link>
          </div>
        )}
        <BookingSection title="Upcoming" bookings={upcoming} onCancel={setCancelling} />
        <BookingSection title="Past & cancelled" bookings={pastOrCancelled} onCancel={setCancelling} />
      </div>

      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Yes, cancel it"
          cancelLabel="Keep booking"
          onConfirm={() => cancelBooking(cancelling)}
          onClose={() => setCancelling(null)}
        >
          You're about to cancel{' '}
          <strong className="text-ink-900">
            {cancelling.tickets === 1 ? '1 ticket' : `${cancelling.tickets} tickets`} for {cancelling.event.name}
          </strong>
          . The seats go back on sale straight away.
        </ConfirmDialog>
      )}
    </div>
  )
}
