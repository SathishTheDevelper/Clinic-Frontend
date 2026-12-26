import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Load data; `reload()` asks again. Old answers never overwrite newer ones. */
export function useFetch(url, params, { paged = false } = {}) {
  const [s, set] = useState({ data: null, meta: null, loading: Boolean(url), error: null }); const n = useRef(0); const key = JSON.stringify(params || {});
  const load = useCallback(async () => {
    if (!url) return; const mine = ++n.current; set((p) => ({ ...p, loading: true, error: null }));
    try { const r = paged ? await api.page(url, JSON.parse(key)) : { items: await api.get(url, JSON.parse(key)) }; if (mine === n.current) set({ data: r.items, meta: r.meta, loading: false, error: null }); } catch (e) { if (mine === n.current) set((p) => ({ ...p, loading: false, error: e })); }
  }, [url, key, paged]);
  useEffect(() => { load(); }, [load]);
  return { ...s, reload: load };
}
