import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App'

test('anonymous visitors land on the login page', async () => {
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
})
