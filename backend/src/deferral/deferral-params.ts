import { BadRequestException } from '@nestjs/common';
import { parseUserId } from '../auth/current-user.guard.js';

/** Parses the `:id` route param as a positive int4; anything else is a 400. */
export function parseRequestId(param: string): number {
  // Same rule as X-User-Id: a positive integer that fits a Postgres integer.
  const id = parseUserId(param);
  if (id === null) {
    throw new BadRequestException('id must be a positive integer');
  }
  return id;
}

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
