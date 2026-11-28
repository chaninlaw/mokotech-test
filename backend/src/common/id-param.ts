import { BadRequestException } from '@nestjs/common';
import { parseUserId } from '../auth/current-user.guard.js';

/** Parses an `:id` route param as a positive int4; anything else is a 400. */
export function parseIdParam(param: string): number {
  // Same rule as X-User-Id: a positive integer that fits a Postgres integer.
  const id = parseUserId(param);
  if (id === null) {
    throw new BadRequestException('id must be a positive integer');
  }
  return id;
}
