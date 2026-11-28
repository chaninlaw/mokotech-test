import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permission tables (ADR 0002) with the role presets seeded, plus inspection
 * cycles and deferral requests. The partial unique indexes keep one open
 * cycle and one pending request per equipment even under concurrent submits.
 */
export class DeferralRequests1795862644465 implements MigrationInterface {
  name = 'DeferralRequests1795862644465';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "inspection_cycle" ("id" SERIAL NOT NULL, "equipment_id" integer NOT NULL, "original_due_date" date NOT NULL, "closed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_40fb64449ceb20ce92ffd6260ff" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "inspection_cycle_one_open_per_equipment" ON "inspection_cycle"  ("equipment_id") WHERE closed_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "deferral_request" ("id" SERIAL NOT NULL, "cycle_id" integer NOT NULL, "equipment_id" integer NOT NULL, "requested_by" integer NOT NULL, "previous_due_date" date NOT NULL, "requested_due_date" date NOT NULL, "reason" text NOT NULL, "status" character varying(20) NOT NULL, "decided_by" integer, "decided_at" TIMESTAMP WITH TIME ZONE, "decision_note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "deferral_request_decided_at_iff_decided" CHECK ((status = 'pending') = (decided_at IS NULL)), CONSTRAINT "deferral_request_status_check" CHECK (status IN ('pending', 'approved', 'rejected', 'expired')), CONSTRAINT "PK_6205193297c7b76a9ed6e7c5d84" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "deferral_request_one_pending_per_equipment" ON "deferral_request"  ("equipment_id") WHERE status = 'pending'`,
    );
    await queryRunner.query(
      `CREATE TABLE "role_attribute" ("role" character varying(30) NOT NULL, "attribute" character varying(60) NOT NULL, CONSTRAINT "PK_dfb09ff07442916abd40d16fef7" PRIMARY KEY ("role", "attribute"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_attribute" ("user_id" integer NOT NULL, "attribute" character varying(60) NOT NULL, CONSTRAINT "PK_2607ab7ff0f48f9a19d7700d657" PRIMARY KEY ("user_id", "attribute"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "inspection_cycle" ADD CONSTRAINT "FK_237decfeb2ca918a036c0ded877" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" ADD CONSTRAINT "FK_60d476e132b0a109f302db34bfa" FOREIGN KEY ("cycle_id") REFERENCES "inspection_cycle"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" ADD CONSTRAINT "FK_52061b30ef0e630a28e6fcfbdaa" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" ADD CONSTRAINT "FK_e912fa4e89deea2550bf954347c" FOREIGN KEY ("requested_by") REFERENCES "app_user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" ADD CONSTRAINT "FK_5103e78bd4947fba9c0ec7814f7" FOREIGN KEY ("decided_by") REFERENCES "app_user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_attribute" ADD CONSTRAINT "FK_f275420017a36caffe4f3fe5ad8" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // A department manager deliberately does not get deferral.approve (§4.2 "instead of the supervisor").
    await queryRunner.query(
      `INSERT INTO "role_attribute" ("role", "attribute") VALUES ('requester', 'deferral.request'), ('supervisor', 'deferral.approve'), ('department_manager', 'deferral.approve_over_limit')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_attribute" DROP CONSTRAINT "FK_f275420017a36caffe4f3fe5ad8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" DROP CONSTRAINT "FK_5103e78bd4947fba9c0ec7814f7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" DROP CONSTRAINT "FK_e912fa4e89deea2550bf954347c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" DROP CONSTRAINT "FK_52061b30ef0e630a28e6fcfbdaa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deferral_request" DROP CONSTRAINT "FK_60d476e132b0a109f302db34bfa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inspection_cycle" DROP CONSTRAINT "FK_237decfeb2ca918a036c0ded877"`,
    );
    await queryRunner.query(`DROP TABLE "user_attribute"`);
    await queryRunner.query(`DROP TABLE "role_attribute"`);
    await queryRunner.query(
      `DROP INDEX "public"."deferral_request_one_pending_per_equipment"`,
    );
    await queryRunner.query(`DROP TABLE "deferral_request"`);
    await queryRunner.query(
      `DROP INDEX "public"."inspection_cycle_one_open_per_equipment"`,
    );
    await queryRunner.query(`DROP TABLE "inspection_cycle"`);
  }
}
