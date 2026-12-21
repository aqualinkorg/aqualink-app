import React from 'react';
import { useSelector } from 'react-redux';
import { reefCheckSurveySelector } from 'store/ReefCheckSurveys/reefCheckSurveySlice';
import type { ReefCheckSubstrate } from 'store/ReefCheckSurveys/types';
import { type ColumnDef, ReefCheckSurveyTable } from './ReefCheckSurveyTable';
import { segmentsTotalSortComparator } from './utils';

type ReefCheckSurveySubstratesTableProps = {
  columns: ColumnDef<ReefCheckSubstrate>[];
  title: string;
  description?: string;
  filter?: (organism: ReefCheckSubstrate) => boolean;
};

export function ReefCheckSurveySubstrates({
  columns,
  title,
  description = '',
  filter = () => true,
}: ReefCheckSurveySubstratesTableProps) {
  const { survey, loading, error } = useSelector(reefCheckSurveySelector);
  const rows =
    survey?.substrates.filter(filter).sort(segmentsTotalSortComparator) ?? [];

  if (error) {
    return null;
  }
  return (
    <ReefCheckSurveyTable<ReefCheckSubstrate>
      data={rows}
      columns={columns}
      title={title}
      loading={loading}
      description={description}
    />
  );
}
