import type { DeferralRequest } from './deferral-request.entity.js';

/**
 * An expired request is a pending one whose requested date is before today
 * (Asia/Bangkok, `YYYY-MM-DD`). On the requested date itself it can still be
 * decided. Date strings in this format compare correctly as text.
 */
export function isExpired(
  request: Pick<DeferralRequest, 'status' | 'requestedDueDate'>,
  today: string,
): boolean {
  return request.status === 'pending' && request.requestedDueDate < today;
}
