import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/client'
import { api } from '../api/endpoints'
import { EVENT_CATEGORIES, type EventCategory, type EventInput, type TicketEvent } from '../api/types'
import { CATEGORY_STYLES } from '../lib/categories'
import { errorMessage } from '../lib/errors'
import { fromDateTimeLocal, toDateTimeLocal } from '../lib/format'
import { Modal } from './Modal'
import { Alert, Button, SelectField, TextField } from './ui'

/** Form values are kept as the strings the inputs produce. */
interface FormValues {
  code: string
  name: string
  venue: string
  category: EventCategory
  starts_at: string // datetime-local value
  price: string
  seats_available: string
}

const EMPTY_FORM: FormValues = {
  code: '',
  name: '',
  venue: '',
  category: 'concert',
  starts_at: '',
  price: '',
  seats_available: '',
}

function toFormValues(event: TicketEvent): FormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    starts_at: toDateTimeLocal(event.starts_at),
    price: String(event.price),
    seats_available: String(event.seats_available),
  }
}

function toPayload(values: FormValues): EventInput {
  return {
    code: values.code.trim(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category,
    starts_at: fromDateTimeLocal(values.starts_at),
    price: Number(values.price),
    seats_available: Number(values.seats_available),
  }
}

/** Only the fields whose value differs from the original event (for a partial PUT). */
function changedFields(original: TicketEvent, next: EventInput): Partial<EventInput> {
  const changes: Partial<EventInput> = {}
  for (const key of Object.keys(next) as (keyof EventInput)[]) {
    const same =
      key === 'starts_at'
        ? new Date(original.starts_at).getTime() === new Date(next.starts_at).getTime()
        : original[key] === next[key]
    if (!same) Object.assign(changes, { [key]: next[key] })
  }
  return changes
}

interface EventFormDialogProps {
  /** The event to edit; omit to create a new one. */
  event?: TicketEvent
  onClose: () => void
  onSaved: (event: TicketEvent) => void
}

export function EventFormDialog({ event, onClose, onSaved }: EventFormDialogProps) {
  const editing = event !== undefined
  const [values, setValues] = useState<FormValues>(event ? toFormValues(event) : EMPTY_FORM)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const complete = Object.values(values).every((value) => value.trim() !== '')
  const changes = editing && complete ? changedFields(event, toPayload(values)) : null
  const canSubmit = complete && (!editing || Object.keys(changes ?? {}).length > 0)

  const bind = (field: keyof FormValues) => ({
    value: values[field],
    onChange: (e: { target: { value: string } }) => setValues((current) => ({ ...current, [field]: e.target.value })),
    error: fieldErrors[field],
  })

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      onSaved(editing ? await api.events.update(event.id, changes ?? {}) : await api.events.create(toPayload(values)))
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {}
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? `Edit ${event.name}` : 'Create event'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Event code"
            placeholder="ROCK-2027"
            required
            autoCapitalize="characters"
            hint="3–20 letters, digits or dashes"
            {...bind('code')}
          />
          <SelectField
            label="Category"
            value={values.category}
            error={fieldErrors.category}
            onChange={(e) => setValues((v) => ({ ...v, category: e.target.value as EventCategory }))}
          >
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_STYLES[category].label}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField label="Name" required {...bind('name')} />
        <TextField label="Venue" required {...bind('venue')} />
        <TextField label="Starts at" type="datetime-local" required {...bind('starts_at')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Ticket price (₹)"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            required
            {...bind('price')}
          />
          <TextField
            label="Seats available"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            required
            {...bind('seats_available')}
          />
        </div>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy} disabled={!canSubmit}>
            {editing ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
