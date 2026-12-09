/** Schools of Institut Universitaire Saint Jean (table `ecole`). */
export type SchoolCode = 'SJI' | 'SJM';

export const SCHOOLS: Record<SchoolCode, string> = {
  SJI: 'Saint Jean Ingénieur',
  SJM: 'Saint Jean School of Management'
};
