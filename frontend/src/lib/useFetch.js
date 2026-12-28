import { useCallback, useEffect, useRef, useState } from 'react';
import { api, peek } from './api';

const pack = (hit) => ({ data: hit?.data ?? null, meta: hit?.meta ?? null });

/**
 * Load data; `reload()` asks the server again.
 * What was seen before shows at once and is refreshed quietly, so a menu opens without waiting.
 *  - live: only data from the last seconds may be reused. For forms, free times and payments, where an old value could do harm.
 *  - keep: while this text stays the same, the old rows stay on screen when the page, sorting or filter changes.
 */
export function useFetch(url, params, { paged = false, live = false, keep } = {}) {
  const key = JSON.stringify(params || {}); const id = `${url}|${key}`; const n = useRef(0);
  const found = () => (url ? peek(url, JSON.parse(key), paged, live) : null);
  const [s, set] = useState(() => { const hit = found(); return { id, url, keep, ...pack(hit), loading: Boolean(url) && !hit, error: null }; });
  // Another address was asked: never show the old answer (it can be another patient) unless `keep` allows it.
  let now = s;
  if (s.id !== id) { const hit = found(); const same = !hit && keep !== undefined && s.keep === keep && s.url === url; now = { ...(same ? { data: s.data, meta: s.meta } : pack(hit)), loading: Boolean(url) && !hit, error: null }; }

  const load = useCallback(async (fresh) => {
    const mine = ++n.current; if (!url) return; const p = JSON.parse(key);
    if (fresh) set((o) => (o.id === id ? { ...o, loading: !o.data, error: null } : o));
    try { const r = paged ? await api.page(url, p, { fresh }) : { items: await api.get(url, p, { fresh }) }; if (mine === n.current) set({ id, url, keep, data: r.items, meta: r.meta ?? null, loading: false, error: null }); }
    catch (error) { if (mine === n.current) set((o) => ({ ...(o.id === id ? o : { id, url, keep, data: null, meta: null }), loading: false, error })); }
  }, [url, key, id, paged, keep]);
  useEffect(() => { load(false); return () => { n.current += 1; }; }, [load]);
  const reload = useCallback(() => load(true), [load]);
  return { data: now.data, meta: now.meta, loading: now.loading, error: now.error, reload };
}
