import { BadRequestException } from '@nestjs/common';

export interface SubmitDeferralInput {
  equipmentId: number;
  /** YYYY-MM-DD */
  requestedDueDate: string;
  /** Trimmed, non-empty. */
  reason: string;
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-30). */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Validates the body of POST /deferral-requests; malformed input is a 400. */
export function parseSubmitDeferral(body: unknown): SubmitDeferralInput {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  const { equipmentId, requestedDueDate, reason } = b;

  if (
    typeof equipmentId !== 'number' ||
    !Number.isInteger(equipmentId) ||
    equipmentId < 1
  ) {
    throw new BadRequestException('equipmentId must be a positive integer');
  }
  if (!isCalendarDate(requestedDueDate)) {
    throw new BadRequestException(
      'requestedDueDate must be a calendar date (YYYY-MM-DD)',
    );
  }
  if (typeof reason !== 'string' || reason.trim() === '') {
    throw new BadRequestException('reason must not be empty');
  }
  return { equipmentId, requestedDueDate, reason: reason.trim() };
}
