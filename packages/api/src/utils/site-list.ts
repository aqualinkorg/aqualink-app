import { omit } from 'lodash';
import { CollectionDataDto } from '../collections/dto/collection-data.dto';
import { Site } from '../sites/sites.entity';

export type SiteListRegion = {
  id: number;
  name: string;
};

export type SiteListReefCheckData = {
  siteId?: number;
  substrate?: string[];
  impact?: string[];
};

export type SiteListItem = {
  id: number;
  name: string | null;
  sensorId: string | null;
  polygon: Site['polygon'];
  nearestNOAALocation: Site['nearestNOAALocation'];
  depth: number | null;
  iframe: string | null;
  status: Site['status'];
  videoStream: string | null;
  maxMonthlyMean: number | null;
  timezone: string | null;
  display: boolean;
  createdAt: Date;
  updatedAt: Date;
  hasSeaphox?: boolean;
  region: SiteListRegion | null;
  sketchFab: Site['sketchFab'] | null;
  applied: boolean;
  collectionData?: CollectionDataDto;
  hasHobo: boolean;
  waterQualitySources?: string[];
  reefCheckData?: SiteListReefCheckData;
  hasReefCheckSite: boolean;
};

type ReefCheckRow = SiteListReefCheckData & {
  organism?: string[];
};

/**
 * Public list item. Detail (`GET /api/sites/:id`) is a different shape and
 * still includes admins, full reef-check site rows, and the full region.
 */
export const toSiteListItem = ({
  site,
  collectionData,
  hasHobo,
  waterQualitySources,
  reefCheckData,
  hasReefCheckSite,
}: {
  site: Site;
  collectionData?: CollectionDataDto;
  hasHobo: boolean;
  waterQualitySources?: string[];
  reefCheckData?: ReefCheckRow;
  hasReefCheckSite: boolean;
}): SiteListItem => {
  const reefCheckListData = reefCheckData
    ? omit(reefCheckData, 'organism')
    : undefined;
  const reefCheck =
    reefCheckListData && Object.keys(reefCheckListData).length
      ? reefCheckListData
      : undefined;

  return {
    id: site.id,
    name: site.name,
    sensorId: site.sensorId,
    polygon: site.polygon,
    nearestNOAALocation: site.nearestNOAALocation,
    depth: site.depth,
    iframe: site.iframe,
    status: site.status,
    videoStream: site.videoStream,
    maxMonthlyMean: site.maxMonthlyMean,
    timezone: site.timezone,
    display: site.display,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
    hasSeaphox: site.hasSeaphox,
    region: site.region ? { id: site.region.id, name: site.region.name } : null,
    sketchFab: site.sketchFab ?? null,
    applied: site.applied,
    collectionData,
    hasHobo,
    ...(waterQualitySources?.length ? { waterQualitySources } : {}),
    ...(reefCheck ? { reefCheckData: reefCheck } : {}),
    hasReefCheckSite,
  };
};
