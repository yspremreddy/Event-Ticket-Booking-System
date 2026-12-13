import type { ReactNode } from 'react'
import { Logo } from '../components/Layout'

/** Split-screen frame shared by the login and registration pages. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -top-24 -left-24 size-96 rounded-full bg-flare-500/30 blur-3xl" aria-hidden="true" />
        <div
          className="absolute right-0 -bottom-32 size-[28rem] rounded-full bg-sun-400/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <Logo />
        </div>
        <div className="relative max-w-md">
          <p className="font-display text-5xl leading-[1.05] font-extrabold">
            Your next{' '}
            <span className="bg-gradient-to-r from-flare-500 to-sun-400 bg-clip-text text-transparent">front-row</span>{' '}
            moment starts here.
          </p>
          <p className="mt-6 text-lg text-white/70">
            Concerts, conferences, sports and theatre: find it, book it, done.
          </p>
        </div>
        <p className="relative text-sm text-white/40">No queues. No paper. Just seats.</p>
      </aside>
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="inline-flex rounded-2xl bg-ink-950 px-4 py-3">
              <Logo />
            </div>
          </div>
          <h1 className="text-3xl font-extrabold text-ink-950">{title}</h1>
          <p className="mt-2 text-stone-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </div>
  )
}
