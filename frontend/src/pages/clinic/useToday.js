import { useFetch } from '../../lib/hooks';

/** The numbers of the dashboard, for page tops. They are already in memory, and hold only what this person may see. */
export const useToday = () => useFetch('/reports/dashboard').data || {};
