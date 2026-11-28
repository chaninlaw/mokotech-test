import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the tables that `seed.sql` already provides, with the same DDL and
 * `IF NOT EXISTS`, so one migration history runs on both the seeded docker DB
 * and the empty CI DB. `seed.sql` stays the source of truth for this DDL.
 */
export class Baseline1764316800000 implements MigrationInterface {
  name = 'Baseline1764316800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS app_user (
          id          integer PRIMARY KEY,
          username    varchar(50)  NOT NULL UNIQUE,
          full_name   varchar(120) NOT NULL,
          role        varchar(30)  NOT NULL
      )
    `);
    await queryRunner.query(
      `COMMENT ON COLUMN app_user.role IS 'requester | supervisor | department_manager'`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS equipment (
          id             integer PRIMARY KEY,
          tag_no         varchar(30)  NOT NULL UNIQUE,
          name           varchar(120) NOT NULL,
          location       varchar(60)  NOT NULL,
          criticality    char(1)      NOT NULL CHECK (criticality IN ('A', 'B', 'C')),
          next_due_date  date         NOT NULL
      )
    `);
  }

  /** No-op: these tables may predate the migration history (seeded DB). */
  async down(): Promise<void> {}
}
