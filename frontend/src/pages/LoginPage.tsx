import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { Alert, Button, TextField } from '../components/ui'
import { errorMessage } from '../lib/errors'
import { AuthShell } from './AuthShell'

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password) // RedirectIfAuthenticated then moves the user on
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to book seats and manage your tickets.">
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" busy={busy} className="w-full">
          Log in
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-stone-600">
        New here?{' '}
        <Link to="/register" className="font-semibold text-flare-600 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}
