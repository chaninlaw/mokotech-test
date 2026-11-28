import { isExpired } from './expiry.js';

describe('isExpired', () => {
  const pending = {
    status: 'pending' as const,
    requestedDueDate: '2026-02-01',
  };

  it('is true for a pending request once its requested date is before today', () => {
    expect(isExpired(pending, '2026-02-02')).toBe(true);
  });

  it('is false on the requested date itself', () => {
    expect(isExpired(pending, '2026-02-01')).toBe(false);
  });

  it.each(['approved', 'rejected', 'expired'] as const)(
    'is false for a %s request',
    (status) => {
      expect(isExpired({ ...pending, status }, '2026-03-01')).toBe(false);
    },
  );
});
