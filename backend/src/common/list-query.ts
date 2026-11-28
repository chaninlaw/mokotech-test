import { BadRequestException } from '@nestjs/common';

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

/** One page of a list, plus the size of the whole (filtered) list. */
export interface Page<T, S> {
  items: T[];
  /** Rows matching `q`, across every page. */
  total: number;
  page: number;
  pageSize: number;
  /** Counts over the whole list, ignoring `q` and paging. */
  summary: S;
}

export interface ListQuery<K extends string> {
  /** 1-based. A page past the end gives no items, not an error. */
  page: number;
  pageSize: number;
  /** Trimmed search text; null when missing or blank. */
  q: string | null;
  /** Null means the list's default order. */
  sort: { key: K; desc: boolean } | null;
}

/**
 * Parses `page`, `pageSize`, `q` and `sort` from the query string.
 * `sort` is one of `sortKeys`, prefixed with `-` for descending.
 * Anything malformed is a 400.
 */
export function parseListQuery<K extends string>(
  query: Record<string, unknown>,
  sortKeys: readonly K[],
): ListQuery<K> {
  return {
    page: positiveInt(query.page, 'page', 1, Number.MAX_SAFE_INTEGER),
    pageSize: positiveInt(
      query.pageSize,
      'pageSize',
      DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE,
    ),
    q: searchText(query.q),
    sort: sortOf(query.sort, sortKeys),
  };
}

function positiveInt(
  value: unknown,
  name: string,
  fallback: number,
  max: number,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) {
    throw new BadRequestException(`${name} must be a positive integer`);
  }
  const n = Number(value);
  if (n > max) {
    throw new BadRequestException(`${name} must be at most ${max}`);
  }
  return n;
}

function searchText(value: unknown): string | null {
  if (value === undefined) return null;
  if (typeof value !== 'string') {
    throw new BadRequestException('q must be a single string');
  }
  const q = value.trim();
  return q === '' ? null : q;
}

function sortOf<K extends string>(
  value: unknown,
  keys: readonly K[],
): ListQuery<K>['sort'] {
  if (value === undefined) return null;
  const desc = typeof value === 'string' && value.startsWith('-');
  const key = typeof value === 'string' ? value.slice(desc ? 1 : 0) : '';
  if (!(keys as readonly string[]).includes(key)) {
    throw new BadRequestException(
      `sort must be one of ${keys.join(', ')}, optionally prefixed with -`,
    );
  }
  return { key: key as K, desc };
}

/** `q` as an ILIKE pattern that matches it anywhere, with `%`, `_` and `\` taken literally. */
export function containsPattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
