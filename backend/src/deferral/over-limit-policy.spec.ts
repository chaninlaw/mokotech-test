import { requiredLevel } from './over-limit-policy.js';

describe('requiredLevel (policy §4.2)', () => {
  const ORIGINAL = '2026-01-20';

  it.each([
    // [criticality, approved deferrals in the cycle, requested date, expected]
    ['A', 0, '2026-01-30', 'standard'],
    ['A', 1, '2026-01-30', 'over_limit'],
    ['A', 2, '2026-01-30', 'over_limit'],
    ['A', 0, '2026-02-18', 'standard'], // 29 days
    ['A', 0, '2026-02-19', 'standard'], // 30 days: still within the limit
    ['A', 0, '2026-02-20', 'over_limit'], // 31 days
    ['B', 5, '2027-01-20', 'standard'],
    ['C', 5, '2027-01-20', 'standard'],
  ] as const)(
    '%s with %i approved deferrals, requested %s → %s',
    (criticality, approvedDeferrals, requestedDueDate, expected) => {
      expect(
        requiredLevel({
          criticality,
          approvedDeferrals,
          originalDueDate: ORIGINAL,
          requestedDueDate,
        }),
      ).toBe(expected);
    },
  );

  it.each([
    // Across a leap day: 2028-02-10 + 30 days = 2028-03-11.
    ['2028-02-10', '2028-03-11', 'standard'],
    ['2028-02-10', '2028-03-12', 'over_limit'],
    // Across a year end.
    ['2026-12-15', '2027-01-14', 'standard'],
    ['2026-12-15', '2027-01-15', 'over_limit'],
  ] as const)(
    'counts calendar days from %s to %s → %s',
    (originalDueDate, requestedDueDate, expected) => {
      expect(
        requiredLevel({
          criticality: 'A',
          approvedDeferrals: 0,
          originalDueDate,
          requestedDueDate,
        }),
      ).toBe(expected);
    },
  );
});
