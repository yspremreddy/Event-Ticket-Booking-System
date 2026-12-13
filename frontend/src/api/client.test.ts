import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '../test/server'
import { ApiError, apiRequest, onUnauthorized, tokenStore } from './client'

afterEach(() => onUnauthorized(null))

/** Await a request that is expected to fail and return its ApiError. */
async function failure(request: Promise<unknown>): Promise<ApiError> {
  try {
    await request
  } catch (error) {
    if (error instanceof ApiError) return error
    throw error
  }
  throw new Error('Expected the request to fail')
}

describe('apiRequest', () => {
  it('sends the stored bearer token', async () => {
    tokenStore.set('abc.def.ghi')
    let authHeader: string | null = null
    server.use(
      http.get('*/api/auth/me', ({ request }) => {
        authHeader = request.headers.get('Authorization')
        return HttpResponse.json({ ok: true })
      }),
    )

    await apiRequest('/api/auth/me')

    expect(authHeader).toBe('Bearer abc.def.ghi')
  })

  it('sends no Authorization header when logged out', async () => {
    let authHeader: string | null = 'unset'
    server.use(
      http.get('*/api/events', ({ request }) => {
        authHeader = request.headers.get('Authorization')
        return HttpResponse.json([])
      }),
    )

    await apiRequest('/api/events')

    expect(authHeader).toBeNull()
  })

  it('sends JSON bodies and parses JSON responses', async () => {
    server.use(
      http.post('*/api/events/7/book', async ({ request }) => {
        expect(request.headers.get('Content-Type')).toBe('application/json')
        return HttpResponse.json({ received: await request.json() }, { status: 201 })
      }),
    )

    const body = await apiRequest('/api/events/7/book', { method: 'POST', body: { tickets: 2 } })

    expect(body).toEqual({ received: { tickets: 2 } })
  })

  it('returns undefined for 204 No Content', async () => {
    server.use(http.delete('*/api/events/7', () => new HttpResponse(null, { status: 204 })))

    await expect(apiRequest('/api/events/7', { method: 'DELETE' })).resolves.toBeUndefined()
  })
})

describe('errors', () => {
  it('turns the API error body into an ApiError', async () => {
    server.use(
      http.post('*/api/events/7/book', () =>
        HttpResponse.json({ detail: 'Only 3 seats left for this event', code: 'NOT_ENOUGH_SEATS' }, { status: 400 }),
      ),
    )

    const error = await failure(apiRequest('/api/events/7/book', { method: 'POST', body: { tickets: 9 } }))

    expect(error).toMatchObject({ status: 400, code: 'NOT_ENOUGH_SEATS', message: 'Only 3 seats left for this event' })
  })

  it('exposes validation errors per field', async () => {
    server.use(
      http.post('*/api/auth/register', () =>
        HttpResponse.json(
          {
            detail: 'Request validation failed',
            code: 'VALIDATION_ERROR',
            errors: [
              { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
              { loc: ['body', 'password'], msg: 'String should have at least 8 characters', type: 'string_too_short' },
            ],
          },
          { status: 422 },
        ),
      ),
    )

    const error = await failure(apiRequest('/api/auth/register', { method: 'POST', body: {} }))

    expect(error.fieldErrors).toEqual({
      email: 'value is not a valid email address',
      password: 'String should have at least 8 characters',
    })
  })

  it('copes with non-JSON error responses', async () => {
    server.use(http.get('*/api/events', () => new HttpResponse('Bad Gateway', { status: 502 })))

    const error = await failure(apiRequest('/api/events'))

    expect(error).toMatchObject({ status: 502, code: 'HTTP_502', message: 'Something went wrong (502)' })
  })

  it('reports network failures clearly', async () => {
    server.use(http.get('*/api/events', () => HttpResponse.error()))

    const error = await failure(apiRequest('/api/events'))

    expect(error).toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: "Can't reach the server. Check your connection.",
    })
  })

  it('notifies the unauthorized listener when a sent token is rejected', async () => {
    tokenStore.set('expired.token.value')
    const listener = vi.fn()
    onUnauthorized(listener)
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ detail: 'Invalid or expired token', code: 'INVALID_TOKEN' }, { status: 401 }),
      ),
    )

    await apiRequest('/api/auth/me').catch(() => undefined)

    expect(listener).toHaveBeenCalledOnce()
  })

  it('does not treat a failed login (no token sent) as a session expiry', async () => {
    const listener = vi.fn()
    onUnauthorized(listener)
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ detail: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, { status: 401 }),
      ),
    )

    await apiRequest('/api/auth/login', { method: 'POST', body: {} }).catch(() => undefined)

    expect(listener).not.toHaveBeenCalled()
  })
})

describe('tokenStore', () => {
  it('persists the token in localStorage', () => {
    tokenStore.set('t1')
    expect(localStorage.getItem('ticketeer.token')).toBe('t1')
    expect(tokenStore.get()).toBe('t1')

    tokenStore.clear()
    expect(tokenStore.get()).toBeNull()
  })
})
