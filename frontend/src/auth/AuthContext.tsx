import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { onUnauthorized, tokenStore } from '../api/client'
import { api } from '../api/endpoints'
import type { User } from '../api/types'
import { AuthContext, type RegisterInput } from './auth-context'

/** Holds the logged-in user; the JWT itself lives in tokenStore (localStorage). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [restoring, setRestoring] = useState(() => tokenStore.get() !== null)

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  // An API call rejected our token (expired / revoked): drop the session.
  useEffect(() => {
    onUnauthorized(logout)
    return () => onUnauthorized(null)
  }, [logout])

  // Restore a session from a token saved by a previous visit.
  useEffect(() => {
    if (!tokenStore.get()) return
    let cancelled = false
    api.auth
      .me()
      .then((me) => !cancelled && setUser(me))
      .catch(() => !cancelled && logout())
      .finally(() => !cancelled && setRestoring(false))
    return () => {
      cancelled = true
    }
  }, [logout])

  const login = useCallback(async (email: string, password: string) => {
    const { access_token, user: loggedIn } = await api.auth.login(email, password)
    tokenStore.set(access_token)
    setUser(loggedIn)
  }, [])

  const register = useCallback(
    async (input: RegisterInput) => {
      await api.auth.register(input)
      await login(input.email, input.password)
    },
    [login],
  )

  const value = useMemo(
    () => ({ user, restoring, login, register, logout }),
    [user, restoring, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
