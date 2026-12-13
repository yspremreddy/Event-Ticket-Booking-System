import { type FormEvent, useState } from 'react'
import { api } from '../api/endpoints'
import type { TicketEvent } from '../api/types'
import { errorMessage } from '../lib/errors'
import { Modal } from './Modal'
import { Alert, Button, TextField } from './ui'

interface AddSeatsDialogProps {
  event: TicketEvent
  onClose: () => void
  onAdded: (event: TicketEvent, seats: number) => void
}

export function AddSeatsDialog({ event, onClose, onAdded }: AddSeatsDialogProps) {
  const [seatsText, setSeatsText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const seats = Number(seatsText)
  const valid = seatsText !== '' && Number.isInteger(seats) && seats >= 1

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      onAdded(await api.events.addSeats(event.id, seats), seats)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Add seats to ${event.name}`}
      description={`Currently ${event.seats_available} seats available.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Seats to add"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          value={seatsText}
          onChange={(e) => setSeatsText(e.target.value)}
          hint={valid ? `New total: ${event.seats_available + seats} seats` : 'A whole number, at least 1.'}
        />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy} disabled={!valid}>
            Add seats
          </Button>
        </div>
      </form>
    </Modal>
  )
}
