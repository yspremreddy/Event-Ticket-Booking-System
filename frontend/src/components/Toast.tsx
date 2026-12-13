import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react'
import { ToastContext, type ToastTone } from './toast-context'
import { cn } from '../lib/cn'

interface Toast {
  id: number
  message: string
  tone: ToastTone
}

const TOAST_MS = 4000

/** Lightweight notifications, announced to screen readers via a polite live region. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])

  const show = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current++
      setToasts((all) => [...all, { id, message, tone }])
      window.setTimeout(() => dismiss(id), TOAST_MS)
    },
    [dismiss],
  )

  const api = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex items-center gap-3 rounded-full px-5 py-3 text-sm font-medium shadow-xl',
              toast.tone === 'success' ? 'bg-ink-900 text-white' : 'bg-rose-600 text-white',
            )}
          >
            <span aria-hidden="true">{toast.tone === 'success' ? '✓' : '!'}</span>
            {toast.message}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="ml-1 opacity-70 hover:opacity-100"
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
