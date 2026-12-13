import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { Alert, Button, TextField } from '../components/ui'
import { errorMessage } from '../lib/errors'
import { AuthShell } from './AuthShell'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type RegisterForm = { full_name: string; email: string; password: string }

/** Friendly checks before a round trip; the API still validates everything. */
function validate(form: RegisterForm): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!form.full_name.trim()) errors.full_name = 'Enter your name'
  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email address'
  if (form.password.length < 8) errors.password = 'Use at least 8 characters'
  return errors
}

export function RegisterPage() {
  const { register } = useAuth()
  const [form, setForm] = useState<RegisterForm>({ full_name: '', email: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const update = (field: keyof RegisterForm) => (e: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: e.target.value }))

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const problems = validate(form)
    setFieldErrors(problems)
    if (Object.keys(problems).length > 0) return
    setBusy(true)
    try {
      await register({ ...form, full_name: form.full_name.trim(), email: form.email.trim() })
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {}
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="It takes ten seconds. Then the good seats are yours.">
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Full name"
          autoComplete="name"
          required
          value={form.full_name}
          onChange={update('full_name')}
          error={fieldErrors.full_name}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={update('email')}
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={form.password}
          onChange={update('password')}
          error={fieldErrors.password}
          hint="At least 8 characters."
        />
        <Button type="submit" busy={busy} className="w-full">
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-stone-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-flare-600 hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  )
}
