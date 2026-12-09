import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Requires Postgres 15+ for NULLS NOT DISTINCT. Local and CI use
 * kartoza/postgis:18-3.6 (Postgres 18, PostGIS 3.6), matching Programize
 * on Postgres 18. survey_point_id stays nullable. NULLS NOT DISTINCT
 * makes one null equal to another, so the unique index identifies
 * site-level rows and REFRESH MATERIALIZED VIEW CONCURRENTLY can match them.
 */
export class ConcurrentLatestDataRefresh1796775000000
  implements MigrationInterface
{
  name = 'ConcurrentLatestDataRefresh1796775000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL statement_timeout = '30min'`);
    await queryRunner.query(`SET LOCAL lock_timeout = '60s'`);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_latest_data_identity" ON "latest_data" ("metric", "source", "site_id", "survey_point_id") NULLS NOT DISTINCT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_latest_data_identity"`);
  }
}
