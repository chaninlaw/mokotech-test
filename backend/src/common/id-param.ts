import { BadRequestException } from '@nestjs/common';

const INT4_MAX = 2_147_483_647;

/**
 * Parses a positive integer that fits a Postgres `integer` column, as used
 * for ids in route params and the X-User-Id header. Anything else is null.
 */
export function parsePositiveInt4(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) {
    return null;
  }
  const n = Number(value);
  return n <= INT4_MAX ? n : null;
}

/** Parses an `:id` route param as a positive int4; anything else is a 400. */
export function parseIdParam(param: string): number {
  const id = parsePositiveInt4(param);
  if (id === null) {
    throw new BadRequestException('id must be a positive integer');
  }
  return id;
}
