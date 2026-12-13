/**
 * Thin fetch wrapper for the Ticketeer API.
 *
 * - Attaches the stored JWT as a bearer token.
 * - Converts the backend's uniform error body `{detail, code, errors?}` into `ApiError`.
 * - Tells the auth layer when a token it sent was rejected (expired session).
 */

const TOKEN_KEY = 'ticketeer.token'

/** Base URL of the API; empty means same origin (Vite proxies /api in development). */
const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? ''

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** Validation messages keyed by field name (from 422 responses). */
  readonly fieldErrors: Record<string, string>

  constructor(status: number, code: string, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

let unauthorizedListener: (() => void) | null = null

/** Register (or clear, with null) the callback run when the API rejects our token. */
export function onUnauthorized(listener: (() => void) | null): void {
  unauthorizedListener = listener
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  query?: URLSearchParams
}

interface ErrorBody {
  detail?: unknown
  code?: unknown
  errors?: { loc: (string | number)[]; msg: string }[]
}

export async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = new URL(path, API_BASE_URL || window.location.origin)
  if (options.query) url.search = options.query.toString()

  const token = tokenStore.get()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the server. Check your connection.")
  }

  if (response.status === 401 && token) unauthorizedListener?.()
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null
  if (!body || typeof body.detail !== 'string') {
    return new ApiError(response.status, `HTTP_${response.status}`, `Something went wrong (${response.status})`)
  }
  const fieldErrors: Record<string, string> = {}
  for (const err of body.errors ?? []) {
    const field = String(err.loc[err.loc.length - 1])
    fieldErrors[field] ??= err.msg
  }
  const code = typeof body.code === 'string' ? body.code : `HTTP_${response.status}`
  return new ApiError(response.status, code, body.detail, fieldErrors)
}
