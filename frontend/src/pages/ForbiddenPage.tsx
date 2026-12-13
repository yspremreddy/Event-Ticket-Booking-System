import { Link } from 'react-router'

export function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-display text-6xl font-extrabold text-flare-500">403</p>
      <h1 className="mt-4 text-3xl font-extrabold">Admins only</h1>
      <p className="mt-3 text-stone-600">This area is for event organisers. Your account can browse and book events.</p>
      <Link to="/events" className="mt-8 inline-block font-semibold text-flare-600 hover:underline">
        Back to events
      </Link>
    </div>
  )
}
