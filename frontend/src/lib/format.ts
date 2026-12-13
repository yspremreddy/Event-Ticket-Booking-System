const LOCALE = 'en-IN'

const priceFormatter = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'INR' })

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** "1 Dec 2098" in the viewer's timezone. */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso))
}

export function formatPrice(amount: number): string {
  return amount === 0 ? 'Free' : priceFormatter.format(amount)
}

/** "Mon, 1 Mar 2027, 2:00 pm" in the viewer's timezone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** API instant -> value for <input type="datetime-local"> (local time, minute precision). */
export function toDateTimeLocal(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** <input type="datetime-local"> value (local time) -> UTC ISO instant the API accepts. */
export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString()
}

const countFormatter = new Intl.NumberFormat('en-IN')

/** "2,500" (Indian digit grouping, matching prices). */
export function formatCount(count: number): string {
  return countFormatter.format(count)
}

/** "1 seat", "2,500 seats". */
export function formatSeats(seats: number): string {
  return seats === 1 ? '1 seat' : `${formatCount(seats)} seats`
}
