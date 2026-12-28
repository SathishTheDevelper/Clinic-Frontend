export { FEATURE } from '../../lib/features';
export const SUB_STATUS = ['Trial', 'Active', 'Past Due', 'Expired', 'Cancelled'];
export const clinicPick = { type: 'remote', url: '/superadmin/clinics', option: (c) => `${c.name} (${c.slug})`, placeholder: 'Search clinic' };
