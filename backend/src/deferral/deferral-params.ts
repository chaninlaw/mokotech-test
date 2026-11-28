import { BadRequestException } from '@nestjs/common';
import { parseIdParam } from '../common/id-param.js';

/** Parses the `:id` route param as a positive int4; anything else is a 400. */
export const parseRequestId = parseIdParam;

/**
 * Reads `decisionNote` from the reject body: trimmed, or null when it is
 * missing, not a string, or blank. The service turns null into a 400 after
 * the permission check, so a user without the right gets 403 first.
 */
export function readDecisionNote(body: unknown): string | null {
  const note =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>).decisionNote
      : undefined;
  if (typeof note !== 'string' || note.trim() === '') return null;
  return note.trim();
}

/** Only the pending list exists for now; any other `status` filter is a 400. */
export function assertPendingFilter(status: unknown): void {
  if (status !== 'pending') {
    throw new BadRequestException('status must be "pending"');
  }
}
