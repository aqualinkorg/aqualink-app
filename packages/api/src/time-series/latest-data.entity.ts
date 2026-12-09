import { ApiProperty } from '@nestjs/swagger';
import {
  Brackets,
  Column,
  DataSource,
  ManyToOne,
  PrimaryGeneratedColumn,
  RelationId,
  ViewEntity,
} from 'typeorm';
import { SiteSurveyPoint } from '../site-survey-points/site-survey-points.entity';
import { Site } from '../sites/sites.entity';
import { SourceType } from '../sites/schemas/source-type.enum';
import { TimeSeries } from './time-series.entity';
import { Metric } from './metrics.enum';

/**
 * Site-level rows have no survey point. Serial ids start at 1, and
 * `no_duplicate_sources` already uses 0 for that case. Postgres 12 unique
 * indexes treat NULL as distinct, so the stored key cannot be null if
 * `REFRESH MATERIALIZED VIEW CONCURRENTLY` is going to match rows.
 * Readers must treat this value as null.
 */
export const LATEST_DATA_NO_SURVEY_POINT_ID = 0;

@ViewEntity({
  expression: (dataSource: DataSource) =>
    dataSource
      .createQueryBuilder()
      .select(
        'DISTINCT ON (metric, type, site_id, sources.survey_point_id) time_series.id',
      )
      .addSelect('metric')
      .addSelect('timestamp')
      .addSelect('value')
      .addSelect('type', 'source')
      .addSelect('site_id')
      // 0 stands in for NULL so the unique index can identify every row.
      .addSelect(
        `COALESCE(sources.survey_point_id, ${LATEST_DATA_NO_SURVEY_POINT_ID})`,
        'survey_point_id',
      )
      .from(TimeSeries, 'time_series')
      .innerJoin('sources', 'sources', 'sources.id = time_series.source_id')
      // A null site_id cannot sit in the unique key. Those sources are not on the map.
      .where('sources.site_id IS NOT NULL')
      .andWhere(
        new Brackets((qb) => {
          // Limit data to the past week. Bonus, it makes view refreshes a lot faster.
          qb.where("timestamp >= current_date - INTERVAL '7 days'")
            // Look a bit further in the past for sonde data
            .orWhere(
              "type IN ('sonde') AND (timestamp >= current_date - INTERVAL '2 years')",
            )
            .orWhere(
              "type IN ('hui') AND (timestamp >= current_date - INTERVAL '2 years')",
            )
            .orWhere(
              "type IN ('sheet_data') AND (timestamp >= current_date - INTERVAL '2 years')",
            )
            .orWhere(
              "type IN ('hwo') AND (timestamp >= current_date - INTERVAL '2 years')",
            );
        }),
      )
      .orderBy(
        'metric, type, site_id, sources.survey_point_id, timestamp',
        'DESC',
      ),
  materialized: true,
})
export class LatestData {
  @ApiProperty({ example: 1 })
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: number;

  @Column({ nullable: false })
  timestamp: Date;

  @ApiProperty({ example: 11.05 })
  @Column({ type: 'float', nullable: false })
  value: number;

  @ManyToOne(() => Site, { onDelete: 'CASCADE', nullable: false })
  site: Site;

  @ApiProperty({ example: 15 })
  @RelationId((latestData: LatestData) => latestData.site)
  siteId: number;

  // Stored value 0 means no survey point. See LATEST_DATA_NO_SURVEY_POINT_ID.
  @ManyToOne(() => SiteSurveyPoint, { onDelete: 'CASCADE', nullable: true })
  surveyPoint: SiteSurveyPoint | null;

  @Column({ type: 'enum', enum: SourceType })
  source: SourceType;

  @Column({ type: 'enum', enum: Metric })
  metric: Metric;
}
