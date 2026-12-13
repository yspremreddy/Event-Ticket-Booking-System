/** Small, shared UI building blocks styled with Tailwind. */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { useId } from 'react'
import { cn } from '../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-flare-500 to-sun-400 text-ink-950 shadow-lg shadow-flare-500/25 hover:brightness-105 focus-visible:outline-flare-500',
  secondary: 'bg-white text-ink-900 ring-1 ring-ink-900/10 hover:bg-stone-100 focus-visible:outline-ink-700',
  ghost: 'text-current hover:bg-white/10 focus-visible:outline-white',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:outline-rose-600',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  busy?: boolean
}

export function Button({ variant = 'primary', busy = false, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        buttonVariants[variant],
        className,
      )}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy && <Spinner className="size-4" />}
      {children}
    </button>
  )
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export function TextField({ label, error, hint, className, id, ...props }: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const messageId = `${inputId}-message`
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink-800">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-ink-900 shadow-sm transition outline-none',
          'placeholder:text-stone-400 focus:ring-4',
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
            : 'border-stone-300 focus:border-flare-500 focus:ring-flare-500/15',
        )}
        {...props}
      />
      {(error || hint) && (
        <p id={messageId} className={cn('mt-1.5 text-sm', error ? 'text-rose-600' : 'text-stone-500')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  error?: string
}

export function SelectField({ label, error, className, id, children, ...props }: SelectFieldProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  return (
    <div className={className}>
      <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-ink-800">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${selectId}-message` : undefined}
        className={cn(
          'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-ink-900 shadow-sm transition outline-none focus:ring-4',
          error
            ? 'border-rose-400 focus:ring-rose-100'
            : 'border-stone-300 focus:border-flare-500 focus:ring-flare-500/15',
        )}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={`${selectId}-message`} className="mt-1.5 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl px-4 py-3 text-sm',
        tone === 'error'
          ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
          : 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
      )}
    >
      {children}
    </div>
  )
}

export function Spinner({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={cn('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-24 text-stone-500">
      <Spinner />
      <span>{label}…</span>
    </div>
  )
}
