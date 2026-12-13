import type { EventCategory } from '../api/types'

interface CategoryStyle {
  label: string
  emoji: string
  /** Tailwind gradient classes for the card header. */
  gradient: string
}

export const CATEGORY_STYLES: Record<EventCategory, CategoryStyle> = {
  concert: { label: 'Concert', emoji: '🎸', gradient: 'from-fuchsia-600 via-flare-500 to-rose-400' },
  conference: { label: 'Conference', emoji: '🎤', gradient: 'from-indigo-600 via-sky-500 to-cyan-400' },
  sports: { label: 'Sports', emoji: '🏟️', gradient: 'from-emerald-600 via-teal-500 to-lime-400' },
  theatre: { label: 'Theatre', emoji: '🎭', gradient: 'from-amber-600 via-orange-500 to-sun-400' },
}
