import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PageLoader } from '../components/ui'
import { ForbiddenPage } from '../pages/ForbiddenPage'
import { useAuth } from './auth-context'

/** Location state used to send users back after logging in. */
export interface FromState {
  from?: string
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, restoring } = useAuth()
  const location = useLocation()
  if (restoring) return <PageLoader label="Checking your session" />
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search } satisfies FromState} />
  return children
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return <RequireAuth>{user?.role === 'admin' ? children : <ForbiddenPage />}</RequireAuth>
}

/**
 * Login/register are pointless once logged in. This is also what moves the
 * user on after a successful login: back to the page they first asked for.
 */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { user, restoring } = useAuth()
  const location = useLocation()
  if (restoring) return <PageLoader label="Checking your session" />
  if (user) return <Navigate to={(location.state as FromState | null)?.from ?? '/events'} replace />
  return children
}
