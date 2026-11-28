import { SystemClock } from './clock.js';

describe('SystemClock', () => {
  it.each([
    // Bangkok is UTC+7 all year (no DST).
    ['2026-01-15T16:59:59Z', '2026-01-15'],
    ['2026-01-15T17:00:00Z', '2026-01-16'],
    ['2026-01-15T18:00:00Z', '2026-01-16'],
    ['2026-12-31T23:00:00Z', '2027-01-01'],
    ['2026-03-01T00:00:00+07:00', '2026-03-01'],
  ])('at %s today in Asia/Bangkok is %s', (instant, expected) => {
    expect(new SystemClock(() => new Date(instant)).today()).toBe(expected);
  });
});
