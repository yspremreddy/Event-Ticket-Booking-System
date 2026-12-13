import { useId } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { cn } from '../lib/cn'

export function Logo() {
  // Unique per instance: a duplicate id inside a hidden (display:none) copy renders the visible one blank.
  const gradientId = `logo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <span className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-white">
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff4d8d" />
            <stop offset="1" stopColor="#ffb547" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${gradientId})`}
          d="M8 14a4 4 0 0 1 4-4h40a4 4 0 0 1 4 4v9a7 7 0 0 0 0 14v9a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4v-9a7 7 0 0 0 0-14z"
        />
        <path stroke="#1a1033" strokeWidth="3" strokeDasharray="4 4" d="M40 14v36" />
      </svg>
      Ticketeer
    </span>
  )
}

function NavItem({ to, children }: { to: string; children: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition',
          isActive ? 'bg-white text-ink-900' : 'text-white/75 hover:bg-white/10 hover:text-white',
        )
      }
    >
      {children}
    </NavLink>
  )
}

/** App chrome for logged-in pages: brand, navigation and account menu. */
export function Layout() {
  const { user, logout } = useAuth()
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <NavLink to="/events" aria-label="Ticketeer home">
            <Logo />
          </NavLink>
          <nav
            aria-label="Main"
            className="order-3 -mx-1 -my-1 flex w-full gap-1 overflow-x-auto px-1 py-1 sm:order-none sm:w-auto"
          >
            <NavItem to="/events">Events</NavItem>
            <NavItem to="/bookings">My bookings</NavItem>
            {user?.role === 'admin' && <NavItem to="/admin/events">Manage events</NavItem>}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right text-sm leading-tight text-white sm:block">
              <span className="block font-medium">{user?.full_name}</span>
              {user?.role === 'admin' && <span className="text-xs text-sun-400">Admin</span>}
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-white/80 ring-1 ring-white/20 transition hover:bg-white/10 hover:text-white"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500">
        Ticketeer · built test-first with FastAPI &amp; React
      </footer>
    </div>
  )
}
