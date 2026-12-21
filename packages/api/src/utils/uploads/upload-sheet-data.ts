import {
  chunk,
  first,
  get,
  groupBy,
  // biome-ignore lint/suspicious/noShadowRestrictedNames: pre-existing, kept when switching from ESLint
  isNaN,
  maxBy,
  minBy,
  uniqBy,
} from 'lodash';
import md5Fle from 'md5-file';
import { Repository } from 'typeorm';
import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import xlsx from 'node-xlsx';
import Bluebird from 'bluebird';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { Site } from '../../sites/sites.entity';
import { SiteSurveyPoint } from '../../site-survey-points/site-survey-points.entity';
import { TimeSeries } from '../../time-series/time-series.entity';
import { Sources } from '../../sites/sources.entity';
import { SourceType } from '../../sites/schemas/source-type.enum';
import { DataUploads } from '../../data-uploads/data-uploads.entity';
import { getSite, surveyPointBelongsToSite } from '../site.utils';
import { GoogleCloudService } from '../../google-cloud/google-cloud.service';
import { getBarometricDiff } from '../sofar';
import { refreshMaterializedView } from '../time-series.utils';
import { Metric } from '../../time-series/metrics.enum';
import { AdminLevel, User } from '../../users/users.entity';
import { DataUploadsSites } from '../../data-uploads/data-uploads-sites.entity';
import { GoogleCloudDir } from '../google-cloud.utils';

function getTimezoneOffset(timezone: string, date: Date) {
  try {
    const timezoneDate = new Date(
      date.toLocaleString('en-US', { timeZone: timezone }),
    );
    return timezoneDate.valueOf() - date.valueOf();
  } catch {
    return 0;
  }
}

interface Repositories {
  siteRepository: Repository<Site>;
  surveyPointRepository: Repository<SiteSurveyPoint>;
  timeSeriesRepository: Repository<TimeSeries>;
  sourcesRepository: Repository<Sources>;
  dataUploadsRepository: Repository<DataUploads>;
  dataUploadsSitesRepository: Repository<DataUploadsSites>;
}

const logger = new Logger('ParseSondeData');

const ACCEPTED_FILE_TYPES = [
  {
    extension: 'xlsx',
    mimetype:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  {
    extension: 'csv',
    mimetype: 'text/csv',
  },
  {
    extension: 'xls',
    mimetype: 'application/vnd.ms-excel',
  },
] as const;
const TIMEZONE_REGEX = /[+-]\d{1,2}:?\d{0,2}\b/;
const SECONDS_IN_DAY = 24 * 60 * 60;
const MISSING_LEAP_YEAR_DAY = SECONDS_IN_DAY * 1000;
const MAGIC_NUMBER_OF_DAYS = 25569;

interface Data {
  timestamp: string;
  value: number;
  metric: Metric;
  source: Sources;
}

const nonMetric = [
  'date',
  'time',
  'timestamp',
  'aqualink_site_id',
  'aqualink_survey_point_id',
  'depth',
] as const;

type NonMetric = (typeof nonMetric)[number];

type Token = Metric | NonMetric;

interface Rule {
  token: Token;
  expression: RegExp;
}

const rules: Rule[] = [
  // Non Metrics
  { token: 'date', expression: /^Date \(MM\/DD\/YYYY\)$/ },
  { token: 'date', expression: /^Date$/ },
  { token: 'time', expression: /^Time \(HH:mm:ss\)$/ },
  { token: 'time', expression: /^Time$/ },
  { token: 'timestamp', expression: /^Date Time$/ },
  { token: 'timestamp', expression: /^Date_Time$/ },
  { token: 'aqualink_site_id', expression: /^aqualink_site_id$/ },
  {
    token: 'aqualink_survey_point_id',
    expression: /^aqualink_survey_point_id$/,
  },
  { token: 'depth', expression: /^depth$/ },
  // Default Metrics
  // should match 'Temp, °C'
  { token: Metric.AIR_TEMPERATURE, expression: /^Temp, .*C$/ },
  // should match 'Temp °C'
  { token: Metric.BOTTOM_TEMPERATURE, expression: /^Temp .*C$/ },
  { token: Metric.BOTTOM_TEMPERATURE, expression: /^Temp$/ },
  { token: Metric.WIND_SPEED, expression: /^Wind Speed, m\/s$/ },
  // should match 'Wind Direction, ø'
  { token: Metric.WIND_DIRECTION, expression: /^Wind Direction, .*$/ },
  // Sonde Metrics
  { token: Metric.CHOLOROPHYLL_RFU, expression: /^Chlorophyll RFU$/ },
  {
    token: Metric.CHOLOROPHYLL_CONCENTRATION,
    expression: /^Chlorophyll ug\/L$/,
  },
  // should match 'Cond µS/cm'
  { token: Metric.CONDUCTIVITY, expression: /^Cond .*S\/cm$/ },
  { token: Metric.WATER_DEPTH, expression: /^Depth m$/ },
  { token: Metric.ODO_SATURATION, expression: /^ODO % sat$/ },
  { token: Metric.ODO_SATURATION, expression: /^DO_sat$/ },
  { token: Metric.ODO_CONCENTRATION, expression: /^ODO mg\/L$/ },
  { token: Metric.ODO_CONCENTRATION, expression: /^DO$/ },
  { token: Metric.SALINITY, expression: /^Sal psu$/ },
  { token: Metric.SALINITY, expression: /^Salinity$/ },
  // should match 'SpCond µS/cm'
  { token: Metric.SPECIFIC_CONDUCTANCE, expression: /^SpCond .*S\/cm$/ },
  { token: Metric.TDS, expression: /^TDS mg\/L$/ },
  { token: Metric.TURBIDITY, expression: /^Turbidity FNU$/ },
  { token: Metric.TURBIDITY, expression: /^Turbidity$/ },
  { token: Metric.TOTAL_SUSPENDED_SOLIDS, expression: /^TSS mg\/L$/ },
  { token: Metric.SONDE_WIPER_POSITION, expression: /^Wiper Position volt$/ },
  { token: Metric.PH, expression: /^pH$/ },
  { token: Metric.PH_MV, expression: /^pH mV$/ },
  { token: Metric.SONDE_BATTERY_VOLTAGE, expression: /^Battery V$/ },
  { token: Metric.SONDE_CABLE_POWER_VOLTAGE, expression: /^Cable Pwr V$/ },
  { token: Metric.PRESSURE, expression: /^Pressure, mbar$/ },
  { token: Metric.PRECIPITATION, expression: /^Rain, mm$/ },
  { token: Metric.RH, expression: /^RH, %$/ },
  { token: Metric.WIND_GUST_SPEED, expression: /^Gust Speed, m\/s$/ },
  // HUI Metrics
  { token: Metric.NITROGEN_TOTAL, expression: /^TotalN$/ },
  { token: Metric.PHOSPHORUS_TOTAL, expression: /^TotalP$/ },
  { token: Metric.PHOSPHORUS, expression: /^Phosphate$/ },
  { token: Metric.SILICATE, expression: /^Silicate$/ },
  { token: Metric.NNN, expression: /^NNN$/ },
  { token: Metric.AMMONIUM, expression: /^NH4$/ },
  // HWO Metrics
  { token: Metric.ENTEROCOCCUS, expression: /^Entero$/ },
  { token: Metric.TURBIDITY_1, expression: /^T1$/ },
  { token: Metric.TURBIDITY_2, expression: /^T2$/ },
  { token: Metric.TURBIDITY_3, expression: /^T3$/ },
  { token: Metric.TURBIDITY_4, expression: /^T4$/ },
  { token: Metric.SALINITY, expression: /^Salinityn \(ppt\)$/ },
  { token: Metric.SALINITY, expression: /^Salinity \(ppt\)$/ },
  { token: Metric.NITROGEN_TOTAL, expression: /^TotalN \(mg\/L\)$/ },
  { token: Metric.PHOSPHORUS_TOTAL, expression: /^TotalP \(mg\/L\)$/ },
  { token: Metric.ENTEROCOCCUS, expression: /^Entero\.\s*$/ },
  { token: Metric.TURBIDITY, expression: /^T avg$/ },
];

export type Mimetype = (typeof ACCEPTED_FILE_TYPES)[number]['mimetype'];

export const fileFilter: MulterOptions['fileFilter'] = (_, file, callback) => {
  if (
    !ACCEPTED_FILE_TYPES.map(({ mimetype }) => mimetype as string).includes(
      file.mimetype,
    )
  ) {
    callback(
      new BadRequestException(
        `Only ${ACCEPTED_FILE_TYPES.map(
          ({ extension }) => `.${extension}`,
        ).join(', ')} files are accepted`,
      ),
      false,
    );
  }
  callback(null, true);
};

const getJsDateFromExcel = (excelDate, timezone) => {
  const delta = excelDate - MAGIC_NUMBER_OF_DAYS;
  const parsed = delta * MISSING_LEAP_YEAR_DAY;

  if (timezone) {
    return new Date(`${parsed} GMT ${timezone}`);
  }

  return new Date(parsed);
};

const expandTwoDigitYear = (dateStr: string): string => {
  const match = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (!match) return dateStr;
  const year = parseInt(match[3], 10);
  const fullYear = year <= 68 ? 2000 + year : 1900 + year;
  return `${match[1]}/${match[2]}/${fullYear}`;
};

const normalizeTimeString = (timeStr: string): string => {
  const match = timeStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return timeStr;
  const rawHours = parseInt(match[1], 10);
  const minutes = match[2];
  const seconds = match[3] ?? '00';
  const period = match[4].toUpperCase();
  const amHours = period === 'AM' && rawHours === 12 ? 0 : rawHours;
  const hours = period === 'PM' && rawHours !== 12 ? amHours + 12 : amHours;
  return `${String(hours).padStart(2, '0')}:${minutes}:${seconds}`;
};

const getTimeStamp = (
  index: number | number[],
  item: any[],
  mimetype?: Mimetype,
  timezone?: string,
) => {
  const isArray = Array.isArray(index);
  if (
    isArray &&
    typeof item[index[0]] === 'string' &&
    typeof item[index[1]] === 'string'
  )
    return new Date(
      `${expandTwoDigitYear(item[index[0]])} ${normalizeTimeString(item[index[1]])}`,
    );
  if (isArray) {
    const date = new Date(Date.UTC(1900, 0));
    // We get the date as days from 1900. We have to subtract 1 to exactly match the date
    date.setDate(item[index[0]] - 1 || 0);
    // in some cases 1:30:00 will be interpreted as 25:30:00. In this representation of time seconds are
    // a number from 0 to 1, so we want to keep only the first 24 hours to avoid such errors (therefore the % 1)
    date.setSeconds(Math.round(SECONDS_IN_DAY * (item[index[1]] % 1 || 0)));
    return date;
  }
  if (!isArray && mimetype === 'text/csv' && timezone)
    return new Date(`${item[index]} GMT ${timezone}`);
  if (!isArray && mimetype === 'text/csv' && !timezone)
    return new Date(item[index]);
  return getJsDateFromExcel(item[index], timezone);
};

const findTimeStampIndex = (
  headerToTokenMap: (Token | undefined)[],
): number | number[] => {
  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const timestampIndex = headerToTokenMap.findIndex((x) => x === 'timestamp');

  if (timestampIndex !== -1) return timestampIndex;

  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const timeIndex = headerToTokenMap.findIndex((x) => x === 'time');
  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const dateIndex = headerToTokenMap.findIndex((x) => x === 'date');

  if (timeIndex === -1 || dateIndex === -1) {
    throw new BadRequestException('Not current timestamp schema');
  }
  return [dateIndex, timeIndex];
};

export const getFilePathData = async (filePath: string) => {
  const workSheetsFromFile = xlsx.parse(filePath, { raw: true });
  const workSheetData = workSheetsFromFile[0]?.data;

  const headerIndex = workSheetData?.findIndex((row) =>
    rules.some((rule) =>
      row.some(
        (cell) => typeof cell === 'string' && rule.expression.test(cell),
      ),
    ),
  );

  const headers = workSheetData[headerIndex] as string[];
  const headerToTokenMap: (Token | undefined)[] = headers.map(
    (x) => rules.find((rule) => rule.expression.test(x))?.token,
  );
  const importedMetrics = headerToTokenMap.filter(
    (x): x is Metric => x !== undefined && !nonMetric.includes(x as NonMetric),
  );
  const hasTurbidityReplicates = [
    Metric.TURBIDITY_1,
    Metric.TURBIDITY_2,
    Metric.TURBIDITY_3,
    Metric.TURBIDITY_4,
  ].some((metric) => importedMetrics.includes(metric));
  const metricsWithTurbidityAvg =
    hasTurbidityReplicates && !importedMetrics.includes(Metric.TURBIDITY)
      ? [...importedMetrics, Metric.TURBIDITY]
      : importedMetrics;
  const ignoredHeaders = headers.filter(
    (x, i) => headerToTokenMap[i] === undefined,
  );
  const signature = await md5Fle(filePath);

  return {
    workSheetData,
    signature,
    ignoredHeaders,
    importedMetrics: metricsWithTurbidityAvg,
    headers,
    headerIndex,
    headerToTokenMap,
  };
};

export const trimWorkSheetData = (
  workSheetData: any[][],
  headers: string[],
  headerIndex: number,
) =>
  (workSheetData ?? [])
    .slice(headerIndex + 1)
    .map((item) => {
      if (item.length === headers.length) return item as string[];
      return undefined;
    })
    .filter((item): item is string[] => item !== undefined);

interface GroupBySitePointDepthProps {
  trimmedWorkSheetData: string[][];
  headerToTokenMap: (Token | undefined)[];
  siteId: number | undefined;
  surveyPointId: number | undefined;
}

const groupBySitePointDepth = ({
  trimmedWorkSheetData,
  headerToTokenMap,
  siteId,
  surveyPointId,
}: GroupBySitePointDepthProps): {
  data: string[][];
  siteId: number;
  surveyPointId?: number;
  depth?: number;
}[] => {
  logger.log('Grouping data');
  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const siteIdIndex = headerToTokenMap.findIndex(
    (x) => x === 'aqualink_site_id',
  );
  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const surveyPointIdIndex = headerToTokenMap.findIndex(
    (x) => x === 'aqualink_survey_point_id',
  );
  // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
  const depthIndex = headerToTokenMap.findIndex((x) => x === 'depth');

  const groupedByMap = new Map<string, string[][]>();

  trimmedWorkSheetData.forEach((val) => {
    const rowSiteId = siteId || val[siteIdIndex] || '';
    const rowSurveyPointId = surveyPointId || val[surveyPointIdIndex] || '';
    const rowDepth = val[depthIndex] || '';

    const key = `${rowSiteId}_${rowSurveyPointId}_${rowDepth}`;
    const item = groupedByMap.get(key);
    if (item !== undefined) {
      item.push(val);
    } else {
      groupedByMap.set(key, [val]);
    }
  });

  return Array.from(groupedByMap).map(([key, data]) => {
    const [rowSiteId, rowSurveyPointId, depth] = key.split('_');
    return {
      data,
      siteId: parseInt(rowSiteId, 10),
      surveyPointId: parseInt(rowSurveyPointId, 10) || undefined,
      depth: parseInt(depth, 10) || undefined,
    };
  });
};

export const convertData = (
  workSheetData: string[][],
  headers: string[],
  fileName: string,
  sourceEntity: Sources,
  headerToTokenMap: (Token | undefined)[],
  siteTimezone: string | null,
  mimetype?: Mimetype,
) => {
  const timestampIndex = findTimeStampIndex(headerToTokenMap);
  const timezone =
    typeof timestampIndex === 'number'
      ? first(headers[timestampIndex].match(TIMEZONE_REGEX))
      : undefined;
  const metricHeadersMap = headerToTokenMap.reduce((acc, token, i) => {
    if (token === undefined || nonMetric.includes(token as NonMetric)) {
      return acc;
    }
    return { ...acc, [i]: token };
  }, {});
  const results = Array(
    workSheetData.length * Object.keys(metricHeadersMap).length,
  );
  let resultsIndex = 0;

  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.time(`Get data from sheet ${fileName}`);

  workSheetData.forEach((row) => {
    const timestampDate = getTimeStamp(timestampIndex, row, mimetype, timezone);
    if (Number.isNaN(timestampDate.getTime())) {
      logger.warn(`Skipping row with invalid timestamp in ${fileName}`);
      return;
    }

    // This need to be done for each row to take into account daylight savings
    // and other things that may affect timezone offset in that exact date
    const offsetInMil =
      siteTimezone !== null
        ? getTimezoneOffset(siteTimezone, timestampDate)
        : 0;

    const timestamp = new Date(
      timestampDate.valueOf() - offsetInMil,
    ).toISOString();

    row.forEach((cell, i) => {
      const metric = metricHeadersMap[i];
      if (metric) {
        results[resultsIndex++] = {
          timestamp,
          value: parseFloat(cell),
          metric: metric as Metric,
          source: sourceEntity,
        };
      }
    });
  }, []);
  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.timeEnd(`Get data from sheet ${fileName}`);

  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.time(`Remove duplicates and empty values ${fileName}`);
  const data = uniqBy(
    results.filter((valueObject) => {
      if (!isNaN(valueObject.value)) {
        return true;
      }
      logger.log('Excluding incompatible value:');
      logger.log(valueObject);
      return false;
    }),
    ({ timestamp, metric, source }) => `${timestamp}, ${metric}, ${source.id}`,
  );
  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.timeEnd(`Remove duplicates and empty values ${fileName}`);

  const turbidityReplicates = [
    Metric.TURBIDITY_1,
    Metric.TURBIDITY_2,
    Metric.TURBIDITY_3,
    Metric.TURBIDITY_4,
  ];
  const replicatesByTimestamp = groupBy(
    data.filter((row) => turbidityReplicates.includes(row.metric)),
    'timestamp',
  );
  const turbidityAverages = Object.entries(replicatesByTimestamp).flatMap(
    ([timestamp, rows]) => {
      if (
        data.some(
          (row) =>
            row.timestamp === timestamp && row.metric === Metric.TURBIDITY,
        )
      ) {
        return [];
      }
      const values = rows.map((row) => row.value);
      if (values.length === 0) {
        return [];
      }
      return [
        {
          timestamp,
          value: values.reduce((sum, value) => sum + value, 0) / values.length,
          metric: Metric.TURBIDITY,
          source: rows[0].source,
        },
      ];
    },
  );

  return turbidityAverages.length > 0 ? [...data, ...turbidityAverages] : data;
};

export const uploadFileToGCloud = async (
  dataUploadsRepository: Repository<DataUploads>,
  signature: string,
  sources: SourceType[],
  fileName: string,
  filePath: string,
  minDate: string | undefined,
  maxDate: string | undefined,
  importedHeaders: Metric[],
) => {
  logger.warn(`Uploading file to google cloud: ${fileName}`);
  const uploadExists = await dataUploadsRepository.findOne({
    where: {
      signature,
    },
  });

  if (uploadExists) {
    Logger.warn(
      `${fileName}: A file upload named '${uploadExists.file}' with the same data already exists`,
    );
    return uploadExists;
  }
  // Initialize google cloud service, to be used for media upload
  const googleCloudService = new GoogleCloudService();

  const fileLocation = await googleCloudService.uploadFileAsync(
    filePath,
    sources.length === 1 ? sources[0] : 'multi_source',
    GoogleCloudDir.DATA_UPLOADS,
    'data_upload',
  );

  const dataUploadsFile = await dataUploadsRepository.save({
    file: fileName,
    signature,
    sensorTypes: sources,
    minDate,
    maxDate,
    metrics: importedHeaders,
    fileLocation,
  });

  return dataUploadsFile;
};

interface FindOrCreateSourceEntityProps {
  site: Site;
  sourceType: SourceType;
  surveyPoint: SiteSurveyPoint | null;
  depth?: number;
  sourcesRepository: Repository<Sources>;
}

export const findOrCreateSourceEntity = async ({
  site,
  sourceType,
  surveyPoint,
  depth,
  sourcesRepository,
}: FindOrCreateSourceEntityProps) => {
  const existingSourceEntity = await sourcesRepository.findOne({
    relations: ['surveyPoint', 'site'],
    where: {
      site: { id: site.id },
      surveyPoint: { id: surveyPoint?.id },
      type: sourceType,
      depth,
    },
  });
  const sourceEntity =
    existingSourceEntity ||
    (await sourcesRepository.save({
      type: sourceType,
      site,
      surveyPoint,
      depth,
    }));
  return sourceEntity;
};

export const saveBatchToTimeSeries = (
  data: QueryDeepPartialEntity<TimeSeries>[],
  timeSeriesRepository: Repository<TimeSeries>,
  batchSize = 100,
) => {
  logger.log(`Saving time series data in batches of ${batchSize}`);
  const inserts = chunk(data, batchSize).map(async (batch: any[]) => {
    try {
      await timeSeriesRepository
        .createQueryBuilder('time_series')
        .insert()
        .values(batch)
        // If there's a conflict, replace data with the new value.
        // onConflict is deprecated, but updating it is tricky.
        // See https://github.com/typeorm/typeorm/issues/8731?fbclid=IwAR2Obg9eObtGNRXaFrtKvkvvVSWfvjtHpFu-VEM47yg89SZcPpxEcZOmcLw
        .onConflict(
          'ON CONSTRAINT "no_duplicate_data" DO UPDATE SET "value" = excluded.value',
        )
        .execute();
    } catch (err) {
      console.warn('The following batch failed to upload:\n', batch);
      console.error(err);
    }
    return true;
  });

  // Return insert promises and print progress updates
  const actionsLength = inserts.length;
  return Bluebird.Promise.each(inserts, (props, idx) => {
    logger.log(`Saved ${idx + 1} out of ${actionsLength} batches`);
  });
};

interface CreateEntitiesAndConvertProps {
  workSheetData: string[][];
  siteId: number;
  surveyPointId?: number;
  headers: string[];
  fileName: string;
  headerToTokenMap: (Token | undefined)[];
  sourceType: SourceType;
  repositories: Repositories;
  depth?: number;
  mimetype?: Mimetype;
  siteTimezone?: boolean;
}

const createEntitiesAndConvert = async ({
  workSheetData,
  siteId,
  surveyPointId,
  headers,
  fileName,
  headerToTokenMap,
  sourceType,
  repositories,
  depth,
  mimetype,
  siteTimezone,
}: CreateEntitiesAndConvertProps) => {
  const [site, surveyPoint] = await Promise.all([
    getSite(siteId, repositories.siteRepository),
    surveyPointId
      ? repositories.surveyPointRepository.findOneBy({
          id: surveyPointId,
        })
      : undefined,
  ]);

  if (surveyPoint) {
    await surveyPointBelongsToSite(
      site.id,
      surveyPoint.id,
      repositories.surveyPointRepository,
    );
  }

  const sourceEntity = await findOrCreateSourceEntity({
    site,
    sourceType,
    surveyPoint: surveyPoint || null,
    depth,
    sourcesRepository: repositories.sourcesRepository,
  });

  const data = convertData(
    workSheetData,
    headers,
    fileName,
    sourceEntity,
    headerToTokenMap,
    siteTimezone ? site.timezone : null,
    mimetype,
  );

  return { data, sourceEntity, site, surveyPoint };
};

interface UploadPerSiteAndPointProps {
  data: Data[];
  site: Site;
  surveyPoint?: SiteSurveyPoint;
  repositories: Repositories;
  dataUploadsFileEntity: DataUploads;
}

const uploadPerSiteAndPoint = async ({
  data,
  site,
  surveyPoint,
  repositories,
  dataUploadsFileEntity,
}: UploadPerSiteAndPointProps) => {
  const dataAsTimeSeriesNoDiffs = data.map((x) => ({
    timestamp: x.timestamp,
    value: x.value,
    metric: x.metric,
    source: x.source,
    dataUpload: dataUploadsFileEntity,
  }));

  const barometricPressures = dataAsTimeSeriesNoDiffs.filter(
    (x) => x.metric === Metric.BAROMETRIC_PRESSURE_TOP,
  );
  const pressuresBySource = groupBy(barometricPressures, 'source.site.id');

  const barometricDiffs = Object.entries(pressuresBySource).map(
    ([key, pressures]) => {
      const sortedPressures = pressures.sort((a, b) => {
        if (a.timestamp > b.timestamp) return 1;
        if (a.timestamp < b.timestamp) return -1;
        return 0;
      });
      const valueDiff = getBarometricDiff(sortedPressures);
      return valueDiff !== null
        ? {
            timestamp: valueDiff.timestamp,
            value: valueDiff.value,
            metric: Metric.BAROMETRIC_PRESSURE_TOP_DIFF,
            source: sortedPressures[1].source,
            dataUpload: dataUploadsFileEntity,
          }
        : undefined;
    },
  );

  const filteredDiffs = barometricDiffs.filter(
    (
      x,
    ): x is {
      timestamp: string;
      value: number;
      metric: Metric;
      source: Sources;
      dataUpload: DataUploads;
    } => x !== undefined,
  );

  const dataAsTimeSeries = [...dataAsTimeSeriesNoDiffs, ...filteredDiffs];

  // Data is too big to added with one bulk insert so we batch the upload.
  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.time(
    `Loading into DB site: ${site.id}, surveyPoint: ${surveyPoint?.id}`,
  );
  await saveBatchToTimeSeries(
    dataAsTimeSeries as QueryDeepPartialEntity<TimeSeries>[],
    repositories.timeSeriesRepository,
  );
  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.timeEnd(
    `Loading into DB site: ${site.id}, surveyPoint: ${surveyPoint?.id}`,
  );

  const minDate = get(
    minBy(dataAsTimeSeries, (item) =>
      new Date(get(item, 'timestamp')).getTime(),
    ),
    'timestamp',
  );
  const maxDate = get(
    maxBy(dataAsTimeSeries, (item) =>
      new Date(get(item, 'timestamp')).getTime(),
    ),
    'timestamp',
  );

  try {
    // This will fail on file re upload
    await repositories.dataUploadsSitesRepository.save({
      dataUpload: dataUploadsFileEntity,
      site,
      surveyPoint,
      minDate,
      maxDate,
    });
  } catch (error: any) {
    logger.warn(error?.message || error);
  }

  logger.log('loading complete');
};

interface UploadTimeSeriesDataProps {
  user?: Express.User & User;
  filePath: string;
  fileName: string;
  siteId: number | undefined;
  surveyPointId: number | undefined;
  sourceType: SourceType;
  repositories: Repositories;
  multiSiteUpload: boolean;
  failOnWarning?: boolean;
  mimetype?: Mimetype;
  siteTimezone?: boolean;
}

export const uploadTimeSeriesData = async ({
  user,
  filePath,
  fileName,
  siteId,
  surveyPointId,
  sourceType,
  repositories,
  multiSiteUpload,
  failOnWarning,
  mimetype,
  siteTimezone,
}: UploadTimeSeriesDataProps) => {
  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.time(`Upload data file ${fileName}`);

  if (!multiSiteUpload && !siteId) {
    throw new BadRequestException('SiteId is undefined');
  }

  const {
    workSheetData,
    signature,
    ignoredHeaders,
    importedMetrics,
    headers,
    headerIndex,
    headerToTokenMap,
  } = await getFilePathData(filePath);

  if (failOnWarning && ignoredHeaders.length > 0) {
    throw new BadRequestException(
      `${fileName}: The columns ${ignoredHeaders
        .map((header) => header.replace(/\r?\n|\r/g, ''))
        .join(', ')} are not configured for import yet and cannot be uploaded.`,
    );
  }

  const siteInfo =
    headerToTokenMap.findIndex(
      (x) => x === 'aqualink_survey_point_id' || x === 'aqualink_site_id',
    ) > -1;
  if (!multiSiteUpload && siteInfo)
    throw new BadRequestException(
      'File can not include aqualink site information, in this type of request',
    );

  if (multiSiteUpload) {
    // user should never be undefined here since this is a protected endpoint
    if (!user) throw new InternalServerErrorException();

    // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
    const siteIdIndex = headerToTokenMap.findIndex(
      (x) => x === 'aqualink_site_id',
    );

    if (siteIdIndex < 0)
      throw new BadRequestException(`no 'aqualink_site_id' column specified`);

    const ids = workSheetData
      .map((x) => x[siteIdIndex])
      .filter((x) => !Number.isNaN(Number(x)));
    const uniqueIds = [...new Map(ids.map((x) => [x, x])).keys()];

    const isSiteAdmin =
      uniqueIds.length > 0
        ? await repositories.siteRepository
            .createQueryBuilder('site')
            .innerJoin('site.admins', 'admins', 'admins.id = :userId', {
              userId: user.id,
            })
            .andWhere('site.id IN (:...siteIds)', { siteIds: uniqueIds })
            .getMany()
        : [];

    const isSuperAdmin = user.adminLevel === AdminLevel.SuperAdmin;

    if (isSiteAdmin.length !== uniqueIds.length && !isSuperAdmin) {
      throw new BadRequestException(`Invalid values for 'aqualink_site_id'`);
    }
  }

  const trimmed = trimWorkSheetData(workSheetData, headers, headerIndex);

  const groupedData = groupBySitePointDepth({
    trimmedWorkSheetData: trimmed,
    headerToTokenMap,
    siteId,
    surveyPointId,
  });

  const converted = await Promise.all(
    groupedData.map((x) =>
      createEntitiesAndConvert({
        workSheetData: x.data,
        siteId: x.siteId,
        surveyPointId: x.surveyPointId,
        depth: x.depth,
        headers,
        fileName,
        headerToTokenMap,
        sourceType,
        repositories,
        mimetype,
        siteTimezone,
      }),
    ),
  );

  const allDataCombined = converted.flatMap((x) => x.data);

  const minDate = get(
    minBy(allDataCombined, (item) =>
      new Date(get(item, 'timestamp')).getTime(),
    ),
    'timestamp',
  );
  const maxDate = get(
    maxBy(allDataCombined, (item) =>
      new Date(get(item, 'timestamp')).getTime(),
    ),
    'timestamp',
  );

  const dataUploadsFile = await uploadFileToGCloud(
    repositories.dataUploadsRepository,
    signature,
    [sourceType],
    fileName,
    filePath,
    minDate,
    maxDate,
    importedMetrics,
  );

  await Promise.all(
    converted.map((x) =>
      uploadPerSiteAndPoint({
        data: x.data,
        site: x.site,
        surveyPoint: x.surveyPoint ?? undefined,
        repositories,
        dataUploadsFileEntity: dataUploadsFile,
      }),
    ),
  );

  refreshMaterializedView(repositories.dataUploadsRepository);

  // biome-ignore lint/suspicious/noConsole: pre-existing, kept when switching from ESLint
  console.timeEnd(`Upload data file ${fileName}`);
  return ignoredHeaders;
};
