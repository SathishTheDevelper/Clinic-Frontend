/**
 * Small memory cache for what every request asks again: the clinic, its plan, its domain, a role.
 * A change on this server clears it at once. Another server notices after the short time given to `cached`.
 */
const memo = new Map(); const LIMIT = 2000; // web addresses come from visitors, so the size must have an end

export function cached(key, ms, load) {
  const hit = memo.get(key); if (hit && hit.until > Date.now()) return hit.value;
  if (memo.size >= LIMIT) memo.clear();
  const row = { until: Date.now() + ms, value: Promise.resolve().then(load) }; memo.set(key, row);
  row.value.catch(() => { if (memo.get(key) === row) memo.delete(key); });
  return row.value;
}
export const forget = () => memo.clear();

const WRITES = ['save', 'updateOne', 'updateMany', 'replaceOne', 'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'deleteOne', 'deleteMany', 'insertMany'];
/** Schema plugin: any change to these records clears the cache. The second clear covers a change saved inside a transaction that ends a moment later. */
export function clearsMemo(schema) {
  const clear = () => { forget(); setTimeout(forget, 1000).unref(); };
  for (const w of WRITES) schema.post(w, clear);
}
