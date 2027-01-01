import axios from 'axios';

// The backend writes its main address into the page when it sends the website. A website hosted alone uses the build setting.
export const ROOT = (document.querySelector('meta[name="clinicos-root"]')?.content || import.meta.env.VITE_ROOT_DOMAIN || 'localhost').toLowerCase();
const host = window.location.hostname.toLowerCase();
const RESERVED = new Set(['www', 'admin', 'api', 'app', 'mail', 'smtp', 'ftp', 'ns1', 'ns2', 'static', 'cdn', 'assets', 'support', 'help', 'status', 'blog', 'billing', 'dev', 'staging', 'test', 'clinicos', 'root', 'autodiscover']);
// Free hosts certify only the main address, so clinics open as /clinic-name on that same address.
export const PATH_CLINICS = /\.(run\.app|onrender\.com|netlify\.app|vercel\.app)$/.test(ROOT);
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
/** Staff login page of the clinic that is open now. On Cloud Run this is /clinic-name/admin, not /admin. */
export const clinicLoginUrl = () => (CLINIC_SLUG ? clinicUrl(CLINIC_SLUG, '/admin') : `${window.location.origin}/admin`);
export const siteHref = (path = '/') => (PATH_CLINICS && CLINIC_SLUG ? `/${CLINIC_SLUG}${path === '/' ? '' : path}` : path);

const base = `${import.meta.env.VITE_API_URL || ''}/api/v1`;
export const http = axios.create({ baseURL: base, withCredentials: true, timeout: 30000 });
let token = null; let refreshing = null; let onSignedOut = () => {};
const clean = (o) => o && Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
/* Answers stay in memory (never on the device) until log out, so a menu that was open before shows at once. */
const FRESH = 5000; const LIMIT = 300; const cache = new Map(); const inflight = new Map(); let gen = 0;
const cacheKey = (paged, u, params) => `${paged ? 'page' : 'get'}:${u}:${JSON.stringify(Object.entries(clean(params) || {}).sort(([a], [b]) => (a < b ? -1 : 1)))}`;
const isFresh = (row) => Boolean(row) && Date.now() - row.at < FRESH;
const forgetAll = () => { gen += 1; cache.clear(); inflight.clear(); };
/** After a save: lists show their old rows until the new ones arrive, but a single record is never shown old. */
const markOld = () => { gen += 1; inflight.clear(); for (const [k, row] of cache) if (/[0-9a-f]{24}/.test(k)) cache.delete(k); else row.at = 0; };
export const peek = (u, params, paged, onlyFresh) => { const row = cache.get(cacheKey(paged, u, params)); return row && (!onlyFresh || isFresh(row)) ? row : null; };
export const setToken = (t) => { if (token !== t) forgetAll(); token = t; };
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
    c.again = true; try { await refresh(); return http(c); } catch { setToken(null); onSignedOut(); }
  }
  let d = r?.data; if (d instanceof Blob) { try { d = JSON.parse(await d.text()); } catch { d = null; } }
  throw new ApiError(d?.error?.message || (r ? 'Something went wrong. Please try again.' : 'Cannot reach the server. Check your internet.'), r?.status, d?.error?.code, d?.error?.details);
});
function read(paged, u, params, fresh) {
  const k = cacheKey(paged, u, params);
  if (!fresh) { if (isFresh(cache.get(k))) return Promise.resolve(cache.get(k)); if (inflight.has(k)) return inflight.get(k); }
  const mine = gen;
  const wait = http.get(u, { params: clean(params) }).then(({ data }) => {
    const row = { data: data.data, meta: data.meta, at: Date.now() };
    if (mine === gen && (!inflight.has(k) || inflight.get(k) === wait)) { cache.delete(k); cache.set(k, row); if (cache.size > LIMIT) cache.delete(cache.keys().next().value); }
    return row;
  }).finally(() => { if (inflight.get(k) === wait) inflight.delete(k); });
  inflight.set(k, wait); return wait;
}
/** Get the first data of a menu before it is opened. `list` holds [address, params, paged]. */
export const prefetch = (list, onlyNew) => Promise.all(list.filter(([u, p, paged]) => !onlyNew || !peek(u, p, paged)).map(([u, p, paged]) => read(paged, u, p).catch(() => {})));
const change = (work) => work.then((r) => r.data.data).finally(markOld);
export const api = {
  get: async (u, params, o) => (await read(false, u, params, o?.fresh)).data, page: async (u, params, o) => { const r = await read(true, u, params, o?.fresh); return { items: r.data, meta: r.meta }; },
  post: (u, b) => change(http.post(u, b ?? {})), put: (u, b) => change(http.put(u, b)), patch: (u, b) => change(http.patch(u, b)), del: (u) => change(http.delete(u)),
  upload: (u, file, fields) => { const f = new FormData(); Object.entries(clean(fields) || {}).forEach(([k, v]) => f.append(k, v)); f.append('file', file); return change(http.post(u, f)); },
};
/** PDF in a new tab. The tab opens first so the browser does not block it. */
export async function openPdf(u) { const w = window.open('', '_blank'); try { const { data } = await http.get(u, { responseType: 'blob' }); const url = URL.createObjectURL(data); if (w) w.location = url; else window.location = url; setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (e) { w?.close(); throw e; } }
export async function download(u, name, params) { const { data } = await http.get(u, { responseType: 'blob', params: clean(params) }); const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
