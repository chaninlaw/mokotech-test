import type { INestApplication } from '@nestjs/common';

/** App-wide HTTP setup shared by main.ts and the test harness. */
export function configureApp(app: INestApplication): void {
  app.enableShutdownHooks();
}
