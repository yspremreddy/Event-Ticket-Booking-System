import { ApiError } from '../api/client'

/** A message fit to show the user for any thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Something unexpected went wrong. Please try again.'
}
