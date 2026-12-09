import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Postgres in this repo is PostGIS 12.1 (docker-compose and CI). App Engine
 * yaml and docs do not name a Cloud SQL major version, so this does not use
 * NULLS NOT DISTINCT (Postgres 15+).
 *
 * survey_point_id is stored as COALESCE(..., 0). 0 is not a survey point.
 * site_id is filtered to NOT NULL so the unique index has no nulls.
 * REFRESH CONCURRENTLY matches rows with `=`, and NULL does not match NULL.
 */
const LATEST_DATA_SQL = `SELECT DISTINCT ON (metric, type, site_id, sources.survey_point_id) "time_series"."id", metric, timestamp, value, type AS "source", site_id, COALESCE(sources.survey_point_id, 0) AS survey_point_id FROM "time_series" "time_series" INNER JOIN "sources" "sources" ON "sources"."id" = "time_series"."source_id" WHERE sources.site_id IS NOT NULL AND (timestamp >= current_date - INTERVAL '7 days' OR type IN ('sonde') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('hui') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('sheet_data') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('hwo') AND (timestamp >= current_date - INTERVAL '2 years')) ORDER BY metric, type, site_id, sources.survey_point_id, timestamp DESC`;

const PREVIOUS_LATEST_DATA_SQL = `SELECT DISTINCT ON (metric, type, site_id, survey_point_id) "time_series"."id", metric, timestamp, value, type AS "source", site_id, survey_point_id FROM "time_series" "time_series" INNER JOIN "sources" "sources" ON "sources"."id" = "time_series"."source_id" WHERE timestamp >= current_date - INTERVAL '7 days' OR type IN ('sonde') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('hui') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('sheet_data') AND (timestamp >= current_date - INTERVAL '2 years') OR type IN ('hwo') AND (timestamp >= current_date - INTERVAL '2 years') ORDER BY metric, type, site_id, survey_point_id, timestamp DESC`;

export class ConcurrentLatestDataRefresh1796775000000
  implements MigrationInterface
{
  name = 'ConcurrentLatestDataRefresh1796775000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL statement_timeout = '30min'`);
    await queryRunner.query(`SET LOCAL lock_timeout = '60s'`);

    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'latest_data', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS "latest_data"`);
    await queryRunner.query(
      `CREATE MATERIALIZED VIEW "latest_data" AS ${LATEST_DATA_SQL}`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_latest_data_identity" ON "latest_data" ("metric", "source", "site_id", "survey_point_id")`,
    );
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      ['public', 'MATERIALIZED_VIEW', 'latest_data', LATEST_DATA_SQL],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL statement_timeout = '30min'`);
    await queryRunner.query(`SET LOCAL lock_timeout = '60s'`);

    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'latest_data', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS "latest_data"`);
    await queryRunner.query(
      `CREATE MATERIALIZED VIEW "latest_data" AS ${PREVIOUS_LATEST_DATA_SQL}`,
    );
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      ['public', 'MATERIALIZED_VIEW', 'latest_data', PREVIOUS_LATEST_DATA_SQL],
    );
  }
}
