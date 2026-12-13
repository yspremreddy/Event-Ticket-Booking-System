import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../App'
import { tokenStore } from '../api/client'
import type { User } from '../api/types'
import { AuthProvider } from '../auth/AuthContext'
import { ToastProvider } from '../components/Toast'
import { server } from './server'

interface RenderAppOptions {
  /** Log this user in (a token is stored and /api/auth/me returns them). */
  user?: User
}

/** Render the whole app at `route`, with real routing, auth and toasts. */
export function renderApp(route: string, { user }: RenderAppOptions = {}) {
  if (user) {
    tokenStore.set('test-token')
    server.use(http.get('*/api/auth/me', () => HttpResponse.json(user)))
  }
  return {
    user: userEvent.setup(),
    ...render(
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    ),
  }
}
