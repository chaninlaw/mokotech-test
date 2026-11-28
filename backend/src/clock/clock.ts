/** Business time zone: every "today" comparison uses the Bangkok calendar date. */
export const BUSINESS_TIME_ZONE = 'Asia/Bangkok';

/**
 * Source of "today" as a `YYYY-MM-DD` calendar date in Asia/Bangkok.
 * Inject this wherever a date is compared with today; tests override it.
 */
export abstract class Clock {
  abstract today(): string;
}

export class SystemClock extends Clock {
  constructor(private readonly now: () => Date = () => new Date()) {
    super();
  }

  today(): string {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(this.now());
  }
}

/** A clock pinned to one calendar date; for tests. */
export class FixedClock extends Clock {
  constructor(private value: string) {
    super();
  }

  set(today: string): void {
    this.value = today;
  }

  today(): string {
    return this.value;
  }
}
