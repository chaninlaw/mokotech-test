import type { Criticality } from '../equipment/equipment.entity.js';

/** Who may decide a request: holders of `deferral.approve`, or of `deferral.approve_over_limit` (§4.2). */
export type RequiredLevel = 'standard' | 'over_limit';

/** Policy §4.2: the furthest a Criticality A deferral may reach past the original due date. */
const MAX_DAYS_PAST_ORIGINAL = 30;

export interface PolicyInput {
  /** The equipment's criticality when the request is decided. */
  criticality: Criticality;
  /** Approved deferrals already in the request's cycle (pending, rejected and expired do not count). */
  approvedDeferrals: number;
  /** The cycle's original due date, `YYYY-MM-DD`. */
  originalDueDate: string;
  /** The date the request asks for, `YYYY-MM-DD`. */
  requestedDueDate: string;
}

/**
 * Policy §4.2: a Criticality A request is over-limit when its cycle already
 * has an approved deferral, or when it asks for more than 30 calendar days
 * past the original due date. Every other request is standard.
 */
export function requiredLevel(input: PolicyInput): RequiredLevel {
  if (input.criticality !== 'A') return 'standard';
  if (input.approvedDeferrals > 0) return 'over_limit';
  const days = daysBetween(input.originalDueDate, input.requestedDueDate);
  return days > MAX_DAYS_PAST_ORIGINAL ? 'over_limit' : 'standard';
}

const MS_PER_DAY = 86_400_000;

/** Calendar days from `from` to `to` (both `YYYY-MM-DD`), counted in UTC so no time zone shifts them. */
function daysBetween(from: string, to: string): number {
  return (utcMidnightMs(to) - utcMidnightMs(from)) / MS_PER_DAY;
}

function utcMidnightMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
