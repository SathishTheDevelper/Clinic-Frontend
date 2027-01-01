import { Home } from './Home';
import { Login, NotFound } from './Login';

export const PAGES = {
  '/': { El: Home, file: 'index.html', title: 'ClinicOS, software for hair and skin clinics', description: 'Appointments, patient records, treatment packages, billing and a booking website for hair and skin clinics, in one system.' },
  '/login/': { El: Login, file: 'login/index.html', title: 'Clinic login, ClinicOS', description: 'Open the login page of your clinic on ClinicOS.' },
  '/404/': { El: NotFound, file: '404.html', title: 'Page not found, ClinicOS', description: 'This page does not exist.', hidden: true },
};
/** The page for an address, with or without the last slash. */
export const pageOf = (path) => { const p = path.replace(/index\.html$/, '').replace(/\/*$/, '/'); return PAGES[p] ? p : '/404/'; };
