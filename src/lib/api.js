import axios from 'axios';

export const ROOT = (import.meta.env.VITE_ROOT_DOMAIN || 'localhost').toLowerCase();
const host = window.location.hostname.toLowerCase();
const RESERVED = new Set(['www', 'admin', 'api', 'app', 'mail', 'smtp', 'ftp', 'ns1', 'ns2', 'static', 'cdn', 'assets', 'support', 'help', 'status', 'blog', 'billing', 'dev', 'staging', 'test', 'clinicos', 'root', 'autodiscover']);
// Free hosts certify only the main address, so clinics open as /clinic-name on that same address.
export const PATH_CLINICS = /\.(onrender\.com|netlify\.app|vercel\.app)$/.test(ROOT);
const onRoot = host === ROOT || host === `www.${ROOT}`;
const firstPath = window.location.pathname.split('/').filter(Boolean)[0] || '';
export const CLINIC_SLUG = PATH_CLINICS && onRoot && firstPath && !RESERVED.has(firstPath) ? firstPath : (!onRoot && host !== `admin.${ROOT}` && host.endsWith(`.${ROOT}`) ? host.slice(0, -(ROOT.length + 1)) : '');
const hostScope = onRoot ? 'root' : host === `admin.${ROOT}` ? 'platform' : 'clinic';
// Free hosts give one address, so /admin on the main site opens the Super Admin panel.
export const SCOPE = PATH_CLINICS && onRoot
  ? (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/') ? 'platform' : CLINIC_SLUG ? 'clinic' : 'root')
  : (hostScope === 'root' && window.location.pathname.startsWith('/admin') ? 'platform' : hostScope);
export const clinicUrl = (slug, path = '') => {
  const port = window.location.port ? `:${window.location.port}` : '';
  if (PATH_CLINICS) return `${window.location.protocol}//${ROOT}${port}/${slug}${path}`;
  return `${window.location.protocol}//${slug}.${ROOT}${port}${path}`;
};
export const siteHref = (path = '/') => (PATH_CLINICS && CLINIC_SLUG ? `/${CLINIC_SLUG}${path === '/' ? '' : path}` : path);

const base = `${import.meta.env.VITE_API_URL || ''}/api/v1`;
export const http = axios.create({ baseURL: base, withCredentials: true, timeout: 30000 });
let token = null; let refreshing = null; let onSignedOut = () => {};
export const setToken = (t) => { token = t; };
export const whenSignedOut = (fn) => { onSignedOut = fn; };

http.interceptors.request.use((c) => { if (token) c.headers.Authorization = `Bearer ${token}`; if (CLINIC_SLUG) c.headers['X-Clinic-Slug'] = CLINIC_SLUG; return c; });
/** The access token lives only in memory. A secure cookie gets a new one; many requests share one refresh. */
export function refresh() {
  refreshing ||= axios.post(`${base}/auth/refresh`, null, { withCredentials: true, headers: CLINIC_SLUG ? { 'X-Clinic-Slug': CLINIC_SLUG } : {} }).then((r) => { token = r.data.data.accessToken; return r.data.data; }).finally(() => { refreshing = null; });
  return refreshing;
}
export class ApiError extends Error { constructor(message, status, code, details) { super(message); this.status = status; this.code = code; this.details = details; } }
http.interceptors.response.use((r) => r, async (e) => {
  const { response: r, config: c } = e;
  if (r?.status === 401 && token && !c.again && !c.url.startsWith('/auth/login')) {
    c.again = true; try { await refresh(); return http(c); } catch { token = null; onSignedOut(); }
  }
  let d = r?.data; if (d instanceof Blob) { try { d = JSON.parse(await d.text()); } catch { d = null; } }
  throw new ApiError(d?.error?.message || (r ? 'Something went wrong. Please try again.' : 'Cannot reach the server. Check your internet.'), r?.status, d?.error?.code, d?.error?.details);
});
const clean = (o) => o && Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
export const api = {
  get: async (u, params) => (await http.get(u, { params: clean(params) })).data.data, page: async (u, params) => { const { data } = await http.get(u, { params: clean(params) }); return { items: data.data, meta: data.meta }; },
  post: async (u, b) => (await http.post(u, b ?? {})).data.data, put: async (u, b) => (await http.put(u, b)).data.data, patch: async (u, b) => (await http.patch(u, b)).data.data, del: async (u) => (await http.delete(u)).data.data,
  upload: async (u, file, fields) => { const f = new FormData(); Object.entries(clean(fields)).forEach(([k, v]) => f.append(k, v)); f.append('file', file); return (await http.post(u, f)).data.data; },
};
/** PDF in a new tab. The tab opens first so the browser does not block it. */
export async function openPdf(u) { const w = window.open('', '_blank'); try { const { data } = await http.get(u, { responseType: 'blob' }); const url = URL.createObjectURL(data); if (w) w.location = url; else window.location = url; setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (e) { w?.close(); throw e; } }
export async function download(u, name, params) { const { data } = await http.get(u, { responseType: 'blob', params: clean(params) }); const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
