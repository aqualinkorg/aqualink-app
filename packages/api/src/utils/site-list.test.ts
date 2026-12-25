import { SiteStatus } from '../sites/sites.entity';
import { SourceType } from '../sites/schemas/source-type.enum';
import { Metric } from '../time-series/metrics.enum';
import {
  collectionDataFromRows,
  waterQualitySourcesFromRows,
} from './collections.utils';
import { toSiteListItem } from './site-list';

describe('GET /api/sites list shape', () => {
  const rows = [
    {
      siteId: 10,
      metric: Metric.SATELLITE_TEMPERATURE,
      value: 29.1,
      source: SourceType.NOAA,
    },
    {
      siteId: 10,
      metric: Metric.SALINITY,
      value: 35,
      source: SourceType.SONDE,
    },
    {
      siteId: 10,
      metric: Metric.PH,
      value: 8.1,
      source: SourceType.SONDE,
    },
    {
      siteId: 10,
      metric: Metric.TURBIDITY,
      value: 1.2,
      source: SourceType.SONDE,
    },
    {
      siteId: 10,
      metric: Metric.ODO_CONCENTRATION,
      value: 6,
      source: SourceType.SONDE,
    },
    {
      siteId: 11,
      metric: Metric.NITROGEN_TOTAL,
      value: 0.4,
      source: SourceType.HUI,
    },
    {
      siteId: 12,
      metric: Metric.PH,
      value: 8,
      source: SourceType.SONDE,
    },
  ];

  it('derives water quality from the same latest_data rows, once per source', () => {
    const sources = waterQualitySourcesFromRows(rows);

    expect(sources.get(10)).toEqual(['sonde']);
    expect(sources.get(11)).toEqual(['hui']);
    expect(sources.get(12)).toBeUndefined();
  });

  it('counts any HUI or HWO data and labels each source by its own name', () => {
    const wq = (siteId: number, source: SourceType, metrics: Metric[]) =>
      metrics.map((metric) => ({ siteId, metric, value: 1, source }));
    const threeMetrics = [Metric.PH, Metric.SALINITY, Metric.ODO_CONCENTRATION];
    const sources = waterQualitySourcesFromRows([
      // HWO metrics are mostly outside the 3-of-5 list.
      ...wq(20, SourceType.HWO, [Metric.NITROGEN_TOTAL]),
      // SeapHOx and sheet uploads qualify with 3 water-quality metrics.
      ...wq(21, SourceType.SEAPHOX, threeMetrics),
      ...wq(22, SourceType.SHEET_DATA, threeMetrics),
      // Metrics are counted per source, not across sources.
      ...wq(23, SourceType.SONDE, [Metric.PH, Metric.SALINITY]),
      ...wq(23, SourceType.SPOTTER, [Metric.ODO_CONCENTRATION]),
      // The same metric twice (two survey points) counts once.
      ...wq(24, SourceType.SONDE, [Metric.PH, Metric.PH, Metric.SALINITY]),
      // Several qualifying sources are all listed.
      ...wq(25, SourceType.SONDE, threeMetrics),
      ...wq(25, SourceType.HUI, [Metric.TURBIDITY]),
    ]);

    expect(sources.get(20)).toEqual(['hwo']);
    expect(sources.get(21)).toEqual(['seaphox']);
    expect(sources.get(22)).toEqual(['sheet_data']);
    expect(sources.get(23)).toBeUndefined();
    expect(sources.get(24)).toBeUndefined();
    expect(sources.get(25)).toEqual(['hui', 'sonde']);
  });

  it('keeps collection metrics the map reads', () => {
    const collection = collectionDataFromRows(rows);

    expect(collection[10]).toMatchObject({
      satelliteTemperature: 29.1,
      salinity: 35,
      ph: 8.1,
    });
    expect(collection[11]).toMatchObject({ nitrogenTotal: 0.4 });
  });

  it('drops admin rows, reef-check site rows, and region geometry', () => {
    const item = toSiteListItem({
      site: {
        id: 10,
        name: 'Reef',
        sensorId: 'SPOT-1',
        polygon: { type: 'Point', coordinates: [1, 2] },
        nearestNOAALocation: { type: 'Point', coordinates: [3, 4] },
        depth: 8,
        iframe: null,
        status: SiteStatus.Deployed,
        videoStream: 'https://youtube.com/watch?v=abc',
        maxMonthlyMean: 28.5,
        timezone: 'Pacific/Honolulu',
        display: true,
        createdAt: new Date('2020-01-01T00:00:00.000Z'),
        updatedAt: new Date('2020-02-01T00:00:00.000Z'),
        hasSeaphox: false,
        region: {
          id: 4,
          name: 'Hawaii',
          polygon: { type: 'Point', coordinates: [0, 0] },
          createdAt: new Date('2019-01-01T00:00:00.000Z'),
          updatedAt: new Date('2019-01-01T00:00:00.000Z'),
        },
        sketchFab: null,
        admins: [{ id: 7, email: 'person@example.com', fullName: 'Person' }],
        reefCheckSites: [
          { id: 'rc-1', reefName: 'Outer', country: 'US', siteId: 10 },
        ],
        applied: false,
      } as any,
      collectionData: { satelliteTemperature: 29.1, tempWeeklyAlert: 1 },
      hasHobo: false,
      waterQualitySources: ['sonde'],
      reefCheckData: {
        siteId: 10,
        organism: ['Butterflyfish', 'Parrotfish'],
        substrate: ['HC'],
        impact: ['low'],
      },
      hasReefCheckSite: true,
    });

    expect(item).not.toHaveProperty('admins');
    expect(item).not.toHaveProperty('reefCheckSites');
    expect(JSON.stringify(item)).not.toContain('person@example.com');
    expect(item.reefCheckData?.organism).toEqual([
      'Butterflyfish',
      'Parrotfish',
    ]);
    expect(item.region).toEqual({ id: 4, name: 'Hawaii' });
    expect(item.hasReefCheckSite).toBe(true);
    expect(item.polygon).toEqual({ type: 'Point', coordinates: [1, 2] });
    expect(item.collectionData).toEqual({
      satelliteTemperature: 29.1,
      tempWeeklyAlert: 1,
    });
    expect(item.waterQualitySources).toEqual(['sonde']);
    expect(item.reefCheckData).toEqual({
      siteId: 10,
      organism: ['Butterflyfish', 'Parrotfish'],
      substrate: ['HC'],
      impact: ['low'],
    });
    expect(item.nearestNOAALocation).toEqual({
      type: 'Point',
      coordinates: [3, 4],
    });
    expect(item.videoStream).toBe('https://youtube.com/watch?v=abc');
    expect(item.createdAt).toEqual(new Date('2020-01-01T00:00:00.000Z'));
  });
});
