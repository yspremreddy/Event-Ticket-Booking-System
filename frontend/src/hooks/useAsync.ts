import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../lib/errors'

export type AsyncState<T> =
  { status: 'loading'; data?: T } | { status: 'success'; data: T } | { status: 'error'; error: string; data?: T }

type Outcome<T> = { ok: true; data: T } | { ok: false; error: string }

interface Settled<T> {
  load: () => Promise<T>
  attempt: number
  outcome: Outcome<T>
}

/**
 * Run `load` whenever it changes (memoise it with useCallback) and expose the
 * result. "Loading" is derived during render: the latest request has not
 * settled yet. Responses from superseded requests are ignored, and the last
 * good data is kept while reloading so lists don't flash empty.
 */
export function useAsync<T>(load: () => Promise<T>): AsyncState<T> & { reload: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [lastData, setLastData] = useState<T | undefined>(undefined)

  useEffect(() => {
    let current = true
    load().then(
      (data) => {
        if (!current) return
        setLastData(data)
        setSettled({ load, attempt, outcome: { ok: true, data } })
      },
      (error: unknown) => {
        if (current) setSettled({ load, attempt, outcome: { ok: false, error: errorMessage(error) } })
      },
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  if (!settled || settled.load !== load || settled.attempt !== attempt) {
    return { status: 'loading', data: lastData, reload }
  }
  if (settled.outcome.ok) return { status: 'success', data: settled.outcome.data, reload }
  return { status: 'error', error: settled.outcome.error, data: lastData, reload }
}
