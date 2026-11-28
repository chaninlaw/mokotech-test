import type { DataSourceOptions } from 'typeorm';
import { Equipment } from '../equipment/equipment.entity.js';
import { AppUser } from '../users/app-user.entity.js';
import { Baseline1764316800000 } from './migrations/1764316800000-Baseline.js';

export const entities = [AppUser, Equipment];
export const migrations = [Baseline1764316800000];

export function dataSourceOptions(
  url = process.env.DATABASE_URL,
): DataSourceOptions {
  if (!url) throw new Error('DATABASE_URL is not set');
  return {
    type: 'postgres',
    url,
    entities,
    migrations,
    migrationsTableName: 'typeorm_migrations',
  };
}
