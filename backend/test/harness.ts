import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Clock, FixedClock } from '../src/clock/clock.js';

export interface UserFixture {
  id: number;
  username?: string;
  fullName?: string;
  role: 'requester' | 'supervisor' | 'department_manager';
}

export interface EquipmentFixture {
  id: number;
  tagNo?: string;
  name?: string;
  location?: string;
  criticality: 'A' | 'B' | 'C';
  nextDueDate: string;
}

/**
 * Boots the real app in-process against DATABASE_URL (migrations already ran
 * in global-setup) with "today" fixed through the clock provider.
 * Tables are emptied on start and on close, so every test brings its own data.
 */
export class TestApp {
  private constructor(
    readonly app: INestApplication<App>,
    readonly clock: FixedClock,
    private readonly dataSource: DataSource,
  ) {}

  static async start({ today = '2026-01-15' } = {}): Promise<TestApp> {
    const clock = new FixedClock(today);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    const testApp = new TestApp(app, clock, app.get(DataSource));
    await testApp.reset();
    return testApp;
  }

  /** Request as the given user id; pass `null` to send no X-User-Id header. */
  as(userId: number | string | null) {
    const server = this.app.getHttpServer();
    const withUser = (req: request.Test) =>
      userId === null ? req : req.set('X-User-Id', String(userId));
    return {
      get: (path: string) => withUser(request(server).get(path)),
      post: (path: string) => withUser(request(server).post(path)),
    };
  }

  async insertUsers(...users: UserFixture[]): Promise<void> {
    for (const u of users) {
      await this.dataSource.query(
        `INSERT INTO app_user (id, username, full_name, role) VALUES ($1, $2, $3, $4)`,
        [u.id, u.username ?? `user${u.id}`, u.fullName ?? `User ${u.id}`, u.role],
      );
    }
  }

  async insertEquipment(...items: EquipmentFixture[]): Promise<void> {
    for (const e of items) {
      await this.dataSource.query(
        `INSERT INTO equipment (id, tag_no, name, location, criticality, next_due_date)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          e.id,
          e.tagNo ?? `TAG-${e.id}`,
          e.name ?? `Equipment ${e.id}`,
          e.location ?? 'Platform A',
          e.criticality,
          e.nextDueDate,
        ],
      );
    }
  }

  /** Grants an extra attribute to one user (user_attribute). */
  async grant(userId: number, attribute: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO user_attribute (user_id, attribute) VALUES ($1, $2)`,
      [userId, attribute],
    );
  }

  /** Raw SQL for asserting database state. */
  query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return this.dataSource.query(sql, params);
  }

  /** Leaves role_attribute alone: its presets come from the migration. */
  async reset(): Promise<void> {
    await this.dataSource.query(`TRUNCATE app_user, equipment CASCADE`);
  }

  async close(): Promise<void> {
    await this.reset();
    await this.app.close();
  }
}
