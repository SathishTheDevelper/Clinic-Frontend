export const group = (l) => Object.entries(Object.groupBy(l, (t) => t.category || 'Treatments')).sort((a, b) => b[1].length - a[1].length);
export const anchor = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** Treatments with a description are the ones the clinic wants to talk about, so they come first. */
export const best = (l, n) => [...l.filter((t) => t.description), ...l.filter((t) => !t.description)].slice(0, n);
