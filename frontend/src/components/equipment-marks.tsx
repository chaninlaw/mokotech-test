import { cn } from 'cn'
import type { Criticality } from '@/lib/api'
import { daysBetween, formatDate, pluralDays, todayInBangkok } from '@/lib/dates'

/** The equipment tag number, drawn like the riveted yellow plate bolted to the asset itself. */
export function TagPlate({ tagNo, size = 'md' }: { tagNo: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'relative inline-flex items-center rounded-[3px] bg-plate font-heading font-semibold whitespace-nowrap text-plate-foreground shadow-[inset_0_-2px_0_rgb(0_0_0/0.16),0_1px_0_rgb(0_0_0/0.12)]',
        // Two rivets, one at each end of the plate.
        'before:absolute before:top-1/2 before:left-1 before:size-1 before:-translate-y-1/2 before:rounded-full before:bg-plate-foreground/35',
        'after:absolute after:top-1/2 after:right-1 after:size-1 after:-translate-y-1/2 after:rounded-full after:bg-plate-foreground/35',
        size === 'md' ? 'px-3 py-0.5 text-base tracking-wide' : 'px-5 py-1 text-3xl tracking-wider before:left-2 after:right-2 before:size-1.5 after:size-1.5',
      )}
    >
      {tagNo}
    </span>
  )
}

const criticalityStyle: Record<Criticality, string> = {
  A: 'bg-foreground text-background border-foreground',
  B: 'border-foreground text-foreground',
  C: 'border-input border-dashed text-steel',
}

/** A heavier mark for a more critical asset: A solid, B outlined, C dashed. */
export function CriticalityMark({ level }: { level: Criticality }) {
  return (
    <span
      title={`Criticality ${level}`}
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-[3px] border-2 font-heading text-base font-bold',
        criticalityStyle[level],
      )}
    >
      <span className="sr-only">Criticality </span>
      {level}
    </span>
  )
}

/**
 * A due date with how far away it is. `isOverdue` comes from the API and decides the red state;
 * the day count is display text only.
 */
export function DueDate({ date, isOverdue }: { date: string; isOverdue: boolean }) {
  const days = daysBetween(todayInBangkok(), date)
  const distance = isOverdue
    ? days < 0
      ? `${pluralDays(-days)} overdue`
      : 'Overdue'
    : days === 0
      ? 'Due today'
      : days > 0
        ? `In ${pluralDays(days)}`
        : null

  return (
    <div className="leading-tight">
      <div className={cn('font-medium', isOverdue && 'text-alarm')}>{formatDate(date)}</div>
      {distance && (
        <div className={cn('text-[0.8rem]', isOverdue ? 'font-semibold text-alarm' : 'text-steel')}>
          {distance}
        </div>
      )}
    </div>
  )
}
