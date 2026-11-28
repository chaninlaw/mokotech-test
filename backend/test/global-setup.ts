import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../src/database/data-source-options.js';

/** Runs the real migration history once against DATABASE_URL before any test. */
export default async function setup(): Promise<void> {
  const dataSource = new DataSource(dataSourceOptions());
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}
