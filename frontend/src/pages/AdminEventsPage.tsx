import { useCallback, useId, useState } from 'react'
import { api } from '../api/endpoints'
import { EMPTY_FILTERS, type TicketEvent } from '../api/types'
import { AddSeatsDialog } from '../components/AddSeatsDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EventFormDialog } from '../components/EventFormDialog'
import { useToast } from '../components/toast-context'
import { Alert, Button, PageLoader } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { CATEGORY_STYLES } from '../lib/categories'
import { cn } from '../lib/cn'
import { formatCount, formatDateTime, formatPrice, formatSeats } from '../lib/format'

type AdminAction =
  | { kind: 'create' }
  | { kind: 'edit'; event: TicketEvent }
  | { kind: 'add-seats'; event: TicketEvent }
  | { kind: 'delete'; event: TicketEvent }

const actionButton = 'rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition'

function AdminEventRow({ event, onAction }: { event: TicketEvent; onAction: (action: AdminAction) => void }) {
  const titleId = useId()
  const style = CATEGORY_STYLES[event.category]
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-900/5 md:flex-row md:items-center"
    >
      <div
        className={cn(
          'hidden size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-2xl md:flex',
          style.gradient,
        )}
        aria-hidden="true"
      >
        {style.emoji}
      </div>
      <div className="min-w-0 flex-1">
        <h3 id={titleId} className="truncate text-lg font-bold text-ink-950">
          {event.name}
        </h3>
        <p className="text-sm text-stone-500">
          <span className="font-mono text-xs tracking-wider">{event.code}</span> · {event.venue} ·{' '}
          {formatDateTime(event.starts_at)}
        </p>
      </div>
      <div className="flex items-center gap-6 text-sm">
        <span className="font-semibold text-ink-900">{formatPrice(event.price)}</span>
        <span className={cn('font-medium', event.seats_available === 0 ? 'text-rose-600' : 'text-stone-600')}>
          {formatSeats(event.seats_available)}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={cn(actionButton, 'ring-stone-300 hover:bg-stone-100')}
          onClick={() => onAction({ kind: 'edit', event })}
        >
          Edit
        </button>
        <button
          type="button"
          className={cn(actionButton, 'ring-stone-300 hover:bg-stone-100')}
          onClick={() => onAction({ kind: 'add-seats', event })}
        >
          Add seats
        </button>
        <button
          type="button"
          className={cn(actionButton, 'text-rose-700 ring-rose-200 hover:bg-rose-50')}
          onClick={() => onAction({ kind: 'delete', event })}
        >
          Delete
        </button>
      </div>
    </article>
  )
}

function Overview({ events }: { events: TicketEvent[] }) {
  const stats = [
    { label: 'Upcoming events', value: events.length },
    { label: 'Seats on sale', value: formatCount(events.reduce((sum, e) => sum + e.seats_available, 0)) },
    { label: 'Sold out', value: events.filter((e) => e.seats_available === 0).length },
  ]
  return (
    <section aria-labelledby="overview-heading" className="mt-8">
      <h2 id="overview-heading" className="sr-only">
        Overview
      </h2>
      <dl className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-900/5 sm:p-5">
            <dt className="text-xs font-medium text-stone-500 sm:text-sm">{stat.label}</dt>
            <dd className="mt-1 font-display text-2xl font-extrabold text-ink-950 sm:text-3xl">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Admin console: create, edit, delete events and add seats. */
export function AdminEventsPage() {
  const loadEvents = useCallback(() => api.events.find(EMPTY_FILTERS), [])
  const events = useAsync(loadEvents)
  const [action, setAction] = useState<AdminAction | null>(null)
  const toast = useToast()

  const done = (message: string) => {
    setAction(null)
    toast.show(message)
    events.reload()
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-wide text-flare-600 uppercase">Admin</p>
          <h1 className="text-4xl font-extrabold text-ink-950">Manage events</h1>
          <p className="mt-2 text-stone-600">Create shows, keep details accurate and release more seats.</p>
        </div>
        <Button onClick={() => setAction({ kind: 'create' })}>
          <span aria-hidden="true">＋</span> New event
        </Button>
      </div>

      {events.data && events.data.length > 0 && <Overview events={events.data} />}

      <div className="mt-6 space-y-3">
        {events.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <Alert>{events.error}</Alert>
            <Button variant="secondary" onClick={events.reload}>
              Try again
            </Button>
          </div>
        )}
        {events.status === 'loading' && !events.data && <PageLoader label="Loading events" />}
        {events.data?.length === 0 && (
          <div className="rounded-3xl border-2 border-dashed border-stone-300 px-6 py-16 text-center">
            <h2 className="text-xl font-bold">No upcoming events</h2>
            <p className="mt-1 text-stone-500">Create the first one to open bookings.</p>
          </div>
        )}
        {events.data?.map((event) => (
          <AdminEventRow key={event.id} event={event} onAction={setAction} />
        ))}
      </div>

      {action?.kind === 'create' && (
        <EventFormDialog onClose={() => setAction(null)} onSaved={() => done('Event created')} />
      )}
      {action?.kind === 'edit' && (
        <EventFormDialog event={action.event} onClose={() => setAction(null)} onSaved={() => done('Event updated')} />
      )}
      {action?.kind === 'add-seats' && (
        <AddSeatsDialog
          event={action.event}
          onClose={() => setAction(null)}
          onAdded={(event, seats) => done(`Added ${seats} seats to ${event.name}`)}
        />
      )}
      {action?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${action.event.name}?`}
          confirmLabel="Delete event"
          onClose={() => setAction(null)}
          onConfirm={async () => {
            await api.events.remove(action.event.id)
            done('Event deleted')
          }}
        >
          This permanently removes <strong className="text-ink-900">{action.event.name}</strong> ({action.event.code}).
          Events with confirmed bookings can't be deleted.
        </ConfirmDialog>
      )}
    </div>
  )
}
