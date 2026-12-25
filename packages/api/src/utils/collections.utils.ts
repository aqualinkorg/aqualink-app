import _, { camelCase } from 'lodash';
import { Repository } from 'typeorm';
import { DynamicCollection } from '../collections/collections.entity';
import { CollectionDataDto } from '../collections/dto/collection-data.dto';
import { Site } from '../sites/sites.entity';
import { SourceType } from '../sites/schemas/source-type.enum';
import { LatestData } from '../time-series/latest-data.entity';
import { Metric } from '../time-series/metrics.enum';

export type LatestListRow = {
  siteId: number | string;
  metric: string;
  value: number;
  source: string;
};

const WATER_QUALITY_METRICS = new Set<string>([
  Metric.ODO_CONCENTRATION,
  Metric.CHOLOROPHYLL_CONCENTRATION,
  Metric.PH,
  Metric.SALINITY,
  Metric.TURBIDITY,
]);

export const collectionDataFromRows = (
  rows: LatestListRow[],
): Record<number, CollectionDataDto> =>
  _(rows)
    .groupBy((row) => row.siteId)
    .mapValues<CollectionDataDto>((data) =>
      data.reduce<CollectionDataDto>(
        (acc, siteData): CollectionDataDto => ({
          ...acc,
          [camelCase(siteData.metric)]: siteData.value,
        }),
        {},
      ),
    )
    .toJSON();

/**
 * Sources that count as water quality data as soon as they have any row.
 * Most of their metrics (enterococcus, nitrogen, phosphorus...) are not in
 * WATER_QUALITY_METRICS.
 */
const ANY_DATA_WATER_QUALITY_SOURCES = new Set<string>([
  SourceType.HUI,
  SourceType.HWO,
]);

/**
 * Water quality sources for each site, from the same latest_data rows as
 * collectionData. A source qualifies if it is HUI or HWO with any data, or
 * if it has at least three distinct metrics from WATER_QUALITY_METRICS
 * (e.g. sonde, seaphox, sheet_data). Each qualifying source is listed once,
 * under its own name.
 */
export const waterQualitySourcesFromRows = (
  rows: LatestListRow[],
): Map<number, string[]> => {
  const grouped = _.groupBy(rows, (row) => row.siteId);

  return new Map(
    Object.entries(grouped).flatMap(([siteId, data]) => {
      const sources = Object.entries(
        _.groupBy(data, (row) => row.source),
      ).flatMap(([source, sourceRows]) => {
        if (ANY_DATA_WATER_QUALITY_SOURCES.has(source)) {
          return [source];
        }
        const metrics = new Set(
          sourceRows
            .map((row) => row.metric)
            .filter((metric) => WATER_QUALITY_METRICS.has(metric)),
        );
        return metrics.size >= 3 ? [source] : [];
      });

      return sources.length
        ? [[Number(siteId), _.sortBy(sources)] as const]
        : [];
    }),
  );
};

const loadNonHoboLatestRows = async (
  sites: Site[],
  latestDataRepository: Repository<LatestData>,
): Promise<LatestListRow[]> => {
  const siteIds = sites.map((site) => site.id);

  if (!siteIds.length) {
    return [];
  }

  return latestDataRepository
    .createQueryBuilder('latest_data')
    .select('id')
    .addSelect('timestamp')
    .addSelect('value')
    .addSelect('site_id', 'siteId')
    .addSelect('survey_point_id', 'surveyPointId')
    .addSelect('metric')
    .addSelect('source')
    .where('site_id IN (:...siteIds)', { siteIds })
    .andWhere('source != :hoboSource', { hoboSource: SourceType.HOBO })
    .getRawMany();
};

export const getCollectionData = async (
  sites: Site[],
  latestDataRepository: Repository<LatestData>,
): Promise<Record<number, CollectionDataDto>> =>
  collectionDataFromRows(
    await loadNonHoboLatestRows(sites, latestDataRepository),
  );

/** One latest_data read for the public site list. */
export const getSiteListLatestData = async (
  sites: Site[],
  latestDataRepository: Repository<LatestData>,
): Promise<{
  collectionData: Record<number, CollectionDataDto>;
  waterQualitySources: Map<number, string[]>;
}> => {
  const rows = await loadNonHoboLatestRows(sites, latestDataRepository);

  return {
    collectionData: collectionDataFromRows(rows),
    waterQualitySources: waterQualitySourcesFromRows(rows),
  };
};

export const heatStressTracker: DynamicCollection = {
  name: 'Heat Stress Tracker',
  sites: [],
  siteIds: [],
  isPublic: true,
};
