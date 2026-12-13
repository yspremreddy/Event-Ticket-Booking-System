import { setupServer } from 'msw/node'

/** MSW server with no default handlers: each test declares the API responses it relies on. */
export const server = setupServer()
