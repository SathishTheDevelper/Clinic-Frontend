/** Services as a visitor thinks of them. A clinic's own groups can hold 80 names, so treatments are sorted by what they are for. The first match wins. */
const RULES = [
  ['laser', 'Laser hair removal', 'Laser sessions that reduce hair growth, planned by area.', (t) => /laser hair/i.test(`${t.category} ${t.name}`)],
  ['hair', 'Hair transplant and hair loss', 'Transplants, PRP and care for thinning hair.', (t) => t.kind === 'hair'],
  ['removal', 'Waxing, threading and hair removal', 'For one small area or the full body.', (t) => /hair removal/i.test(`${t.category} ${t.name}`) || /wax|thread|sugaring|electrolysis/i.test(t.name)],
  ['peel', 'Skin peels', 'A peel solution chosen for your skin type.', (t) => /peel/i.test(t.name)],
  ['facial', 'Facials and masks', 'Cleansing, massage, masks and hydration.', (t) => /facials?\b|mask|\baura\b|\bspa\b|dermaplaning|dermabrasion/i.test(t.name)],
  ['acne', 'Acne, scars and texture', 'Care for active acne, marks and uneven skin.', (t) => /acne|scar|rosacea|microneedling/i.test(t.name)],
  ['lift', 'Botox, fillers and firming', 'Small injections and firming without surgery.', (t) => /botox|filler|crow|masseter|^forehead$|gummy|hifu|lift|tighten|anti-?age?ing|chin|coolsculpt|profhilo|booster/i.test(t.name)],
  ['glow', 'Pigmentation and glow', 'Care for dark patches, tan and uneven tone.', (t) => /pigmentation|melan|melasma|bright|glow|glutathione|vit(amin)? ?c|cosmelon|\btan\b|\bled\b|\bipl\b|laser skin|laser therapy/i.test(t.name)],
];
const MORE = { key: 'more', name: 'More treatments', text: 'Other care at the clinic.' };
const ORDER = ['facial', 'hair', 'acne', 'laser', 'peel', 'glow', 'lift', 'removal'];
export const serviceKey = (t) => RULES.find((r) => r[3](t))?.[0] || 'more';
/** [{ key, name, text, items }]. Services with one treatment go to "More treatments". */
export function services(l) {
  const by = Object.groupBy(l, serviceKey); const out = []; const rest = by.more || [];
  for (const key of ORDER) { if (!by[key]) continue; if (by[key].length < 2) { rest.push(...by[key]); continue; } const [, name, text] = RULES.find((r) => r[0] === key); out.push({ key, name, text, items: by[key] }); }
  if (rest.length) out.push({ ...MORE, items: rest }); return out;
}
