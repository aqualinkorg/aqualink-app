import type { ReefCheckOrganism } from 'store/ReefCheckSurveys/types';
import { mean } from 'lodash';
import type { ColumnDef } from '../ReefCheckSurveyTable';

export const bleachingColumns: ColumnDef<ReefCheckOrganism>[] = [
  { field: 'organism', header: 'Bleaching and Coral Diseases Type' },
  {
    field: ({ s1 }) => `${s1}%`,
    header: 's1 (0-20m)',
    align: 'center',
    width: 200,
  },
  {
    field: ({ s2 }) => `${s2}%`,
    header: 's2 (25-45m)',
    align: 'center',
    width: 200,
  },
  {
    field: ({ s3 }) => `${s3}%`,
    header: 's3 (50-70m)',
    align: 'center',
    width: 200,
  },
  {
    field: ({ s4 }) => `${s4}%`,
    header: 's4 (75-95m)',
    align: 'center',
    width: 200,
  },
  {
    field: (row) => `${mean([row.s1, row.s2, row.s3, row.s4])}%`,
    header: 'Average % per 100m²',
    align: 'center',
    width: 200,
  },
];
