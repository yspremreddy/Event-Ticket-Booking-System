/** Card-shaped placeholders shown while events load, so the layout doesn't jump. */
export function EventGridSkeleton({ label, count = 6 }: { label: string; count?: number }) {
  return (
    <div role="status" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-900/5"
          aria-hidden="true"
        >
          <div className="h-36 animate-pulse bg-stone-200" />
          <div className="space-y-3 p-5">
            <div className="h-4 w-3/4 animate-pulse rounded-full bg-stone-200" />
            <div className="h-4 w-1/2 animate-pulse rounded-full bg-stone-200" />
            <div className="flex items-center justify-between pt-6">
              <div className="h-6 w-20 animate-pulse rounded-full bg-stone-200" />
              <div className="h-10 w-24 animate-pulse rounded-full bg-stone-200" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
