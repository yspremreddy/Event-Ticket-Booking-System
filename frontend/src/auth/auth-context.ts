import { createContext, useContext } from 'react'
import type { User } from '../api/types'

export interface RegisterInput {
  full_name: string
  email: string
  password: string
}

export interface AuthState {
  user: User | null
  /** True until a stored token has been checked against the API. */
  restoring: boolean
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>')
  return auth
}
