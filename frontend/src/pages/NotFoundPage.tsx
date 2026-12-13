import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-display text-6xl font-extrabold text-flare-500">404</p>
      <h1 className="mt-4 text-3xl font-extrabold">Page not found</h1>
      <p className="mt-3 text-stone-600">That page doesn't exist, or the show already moved on.</p>
      <Link to="/events" className="mt-8 inline-block font-semibold text-flare-600 hover:underline">
        Browse events
      </Link>
    </div>
  )
}
