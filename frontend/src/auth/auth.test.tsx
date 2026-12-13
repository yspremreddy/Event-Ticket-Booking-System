import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { tokenStore } from '../api/client'
import { aUser } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

function emptyCatalogue() {
  server.use(http.get('*/api/events', () => HttpResponse.json([])))
}

describe('login', () => {
  it('logs in and lands on the events dashboard', async () => {
    emptyCatalogue()
    const ada = aUser()
    server.use(
      http.post('*/api/auth/login', async ({ request }) => {
        expect(await request.json()).toEqual({ email: 'ada@example.com', password: 'correct-horse' })
        return HttpResponse.json({ access_token: 'jwt-1', token_type: 'bearer', expires_in: 3600, user: ada })
      }),
    )
    const { user } = renderApp('/login')

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-horse')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    expect(tokenStore.get()).toBe('jwt-1')
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
  })

  it('shows the API error for bad credentials', async () => {
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ detail: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, { status: 401 }),
      ),
    )
    const { user } = renderApp('/login')

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
    expect(tokenStore.get()).toBeNull()
  })

  it('links to registration', () => {
    renderApp('/login')

    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register')
  })
})

describe('registration', () => {
  it('checks the form in the browser before calling the API', async () => {
    let called = false
    server.use(
      http.post('*/api/auth/register', () => {
        called = true
        return HttpResponse.json({}, { status: 500 })
      }),
    )
    const { user } = renderApp('/register')

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Enter your name')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(called).toBe(false)

    await user.type(screen.getByLabelText('Email'), 'grace@')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('creates the account, logs in and opens the dashboard', async () => {
    emptyCatalogue()
    const grace = aUser({ id: 2, email: 'grace@example.com', full_name: 'Grace Hopper' })
    server.use(
      http.post('*/api/auth/register', async ({ request }) => {
        expect(await request.json()).toEqual({
          full_name: 'Grace Hopper',
          email: 'grace@example.com',
          password: 'cobol-rules-1959',
        })
        return HttpResponse.json(grace, { status: 201 })
      }),
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ access_token: 'jwt-2', token_type: 'bearer', expires_in: 3600, user: grace }),
      ),
    )
    const { user } = renderApp('/register')

    await user.type(screen.getByLabelText('Full name'), 'Grace Hopper')
    await user.type(screen.getByLabelText('Email'), 'grace@example.com')
    await user.type(screen.getByLabelText('Password'), 'cobol-rules-1959')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    expect(tokenStore.get()).toBe('jwt-2')
  })

  it('shows field errors returned by the API', async () => {
    server.use(
      http.post('*/api/auth/register', () =>
        HttpResponse.json(
          {
            detail: 'Request validation failed',
            code: 'VALIDATION_ERROR',
            errors: [{ loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' }],
          },
          { status: 422 },
        ),
      ),
    )
    const { user } = renderApp('/register')

    await user.type(screen.getByLabelText('Full name'), 'Grace Hopper')
    // Passes the browser check; the server's email validator rejects reserved domains.
    await user.type(screen.getByLabelText('Email'), 'grace@example.invalid')
    await user.type(screen.getByLabelText('Password'), 'cobol-rules-1959')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('value is not a valid email address')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a conflict message for an email that is already registered', async () => {
    server.use(
      http.post('*/api/auth/register', () =>
        HttpResponse.json(
          { detail: 'This email is already registered', code: 'EMAIL_ALREADY_REGISTERED' },
          { status: 409 },
        ),
      ),
    )
    const { user } = renderApp('/register')

    await user.type(screen.getByLabelText('Full name'), 'Grace Hopper')
    await user.type(screen.getByLabelText('Email'), 'grace@example.com')
    await user.type(screen.getByLabelText('Password'), 'cobol-rules-1959')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This email is already registered')
  })
})

describe('sessions and route protection', () => {
  it('restores the session from a stored token', async () => {
    emptyCatalogue()
    renderApp('/events', { user: aUser({ full_name: 'Ada Lovelace' }) })

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
  })

  it('sends anonymous visitors to login, then back to where they were going', async () => {
    server.use(
      http.get('*/api/bookings/me', () => HttpResponse.json([])),
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ access_token: 'jwt-3', token_type: 'bearer', expires_in: 3600, user: aUser() }),
      ),
    )
    const { user } = renderApp('/bookings')

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-horse')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument()
  })

  it('treats an expired stored token as logged out', async () => {
    tokenStore.set('expired')
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ detail: 'Invalid or expired token', code: 'INVALID_TOKEN' }, { status: 401 }),
      ),
    )
    renderApp('/events')

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(tokenStore.get()).toBeNull()
  })

  it('redirects logged-in users away from the login page', async () => {
    emptyCatalogue()
    renderApp('/login', { user: aUser() })

    expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
  })

  it('logs out', async () => {
    emptyCatalogue()
    const { user } = renderApp('/events', { user: aUser() })

    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(tokenStore.get()).toBeNull()
  })
})

describe('admin access', () => {
  it('shows the admin link only to admins', async () => {
    emptyCatalogue()
    renderApp('/events', { user: aUser({ role: 'admin' }) })

    expect(await screen.findByRole('link', { name: 'Manage events' })).toBeInTheDocument()
  })

  it('hides the admin link from regular users', async () => {
    emptyCatalogue()
    renderApp('/events', { user: aUser() })

    await screen.findByText('Ada Lovelace')
    expect(screen.queryByRole('link', { name: 'Manage events' })).not.toBeInTheDocument()
  })

  it('blocks regular users from the admin page', async () => {
    renderApp('/admin/events', { user: aUser() })

    expect(await screen.findByRole('heading', { name: 'Admins only' })).toBeInTheDocument()
  })
})

describe('unknown routes', () => {
  it('shows a not-found page', async () => {
    renderApp('/nope', { user: aUser() })

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument())
  })
})

describe('branding', () => {
  it('gives every logo its own gradient so none renders blank', () => {
    renderApp('/login')

    const ids = [...document.querySelectorAll('linearGradient')].map((gradient) => gradient.id)
    expect(ids.length).toBeGreaterThanOrEqual(2)
    expect(new Set(ids).size).toBe(ids.length)
    for (const path of document.querySelectorAll('path[fill^="url(#"]')) {
      expect(ids).toContain(path.getAttribute('fill')!.slice(5, -1))
    }
  })
})
