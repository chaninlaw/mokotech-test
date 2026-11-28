import type { DataSourceOptions } from 'typeorm';
import { DeferralRequest } from '../deferral/deferral-request.entity.js';
import { InspectionCycle } from '../deferral/inspection-cycle.entity.js';
import { Equipment } from '../equipment/equipment.entity.js';
import { RoleAttribute } from '../permissions/role-attribute.entity.js';
import { UserAttribute } from '../permissions/user-attribute.entity.js';
import { AppUser } from '../users/app-user.entity.js';
import { Baseline1764316800000 } from './migrations/1764316800000-Baseline.js';
import { DeferralRequests1795862644465 } from './migrations/1795862644465-DeferralRequests.js';

export const entities = [
  AppUser,
  Equipment,
  RoleAttribute,
  UserAttribute,
  InspectionCycle,
  DeferralRequest,
];
export const migrations = [
  Baseline1764316800000,
  DeferralRequests1795862644465,
];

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
