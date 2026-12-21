import { Metric } from '../time-series/metrics.enum';

// This enum should always be a subset of Metric enum
export enum WindWaveMetric {
  // biome-ignore lint/style/useLiteralEnumMembers: pre-existing, kept when switching from ESLint
  SIGNIFICANT_WAVE_HEIGHT = Metric.SIGNIFICANT_WAVE_HEIGHT,
  // biome-ignore lint/style/useLiteralEnumMembers: pre-existing, kept when switching from ESLint
  WAVE_MEAN_DIRECTION = Metric.WAVE_MEAN_DIRECTION,
  // biome-ignore lint/style/useLiteralEnumMembers: pre-existing, kept when switching from ESLint
  WAVE_MEAN_PERIOD = Metric.WAVE_MEAN_PERIOD,
  // biome-ignore lint/style/useLiteralEnumMembers: pre-existing, kept when switching from ESLint
  WIND_SPEED = Metric.WIND_SPEED,
  // biome-ignore lint/style/useLiteralEnumMembers: pre-existing, kept when switching from ESLint
  WIND_DIRECTION = Metric.WIND_DIRECTION,
}
