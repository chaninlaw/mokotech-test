// Display helpers only. Every status (overdue, expired, approval level) comes from the API;
// these just turn YYYY-MM-DD strings into friendlier text.

const DAY_MS = 86_400_000

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

function toUtc(date: string): number {
  return Date.parse(`${date}T00:00:00Z`)
}

/** "3 Dec 2026" from "2026-12-03". */
export function formatDate(date: string): string {
  return dateFormat.format(toUtc(date))
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS)
}

/** Today's date in Asia/Bangkok, the same calendar the API uses, as YYYY-MM-DD. */
export function todayInBangkok(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())
}

export function pluralDays(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`
}
