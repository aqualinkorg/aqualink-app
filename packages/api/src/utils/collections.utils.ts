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

const SONDE_WATER_QUALITY_METRICS = new Set<string>([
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
 * Same rule as the old second latest_data scan: any hui row, or at least
 * three sonde water-quality metric rows. Each source is listed once.
 * Callers that only check `.length` keep the same match.
 */
export const waterQualitySourcesFromRows = (
  rows: LatestListRow[],
): Map<number, string[]> => {
  const grouped = _.groupBy(rows, (row) => row.siteId);

  return new Map(
    Object.entries(grouped).flatMap(([siteId, data]) => {
      const sources = [
        ...(data.some((row) => row.source === SourceType.HUI)
          ? [SourceType.HUI]
          : []),
        ...(data.filter((row) => SONDE_WATER_QUALITY_METRICS.has(row.metric))
          .length >= 3
          ? [SourceType.SONDE]
          : []),
      ];

      return sources.length ? [[Number(siteId), sources] as const] : [];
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
