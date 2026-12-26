/** The look of each website design. Names, descriptions and default colours come from the API (backend/src/lib/themes.js). */
export const THEME = {
  classic: { vars: {} },
  atlas: { font: () => import('@fontsource-variable/bricolage-grotesque'), tint: 'a', vars: { '--font-head': '"Bricolage Grotesque Variable", var(--font-sans)', '--r': '6px', '--rb': '6px', '--ink': '#2a1524', '--body': '#5a4452', '--muted': '#735d6b', '--line': '#eadbe0', '--edge': '#cdb8c1' } },
  glow: { font: () => import('@fontsource-variable/urbanist'), tint: 'a', vars: { '--font-head': '"Urbanist Variable", var(--font-sans)', '--font-body': '"Urbanist Variable", var(--font-sans)', '--r': '34px', '--ink': '#3c1f2d', '--body': '#654a57', '--muted': '#7a5f6c', '--line': '#f3dce3', '--edge': '#dcbcc8' } },
  compass: { font: () => Promise.all([import('@fontsource-variable/libre-baskerville'), import('@fontsource-variable/hanken-grotesk')]), tint: 'a', paper: '#ede3c8', onLight: '#2a1b0d', vars: { '--font-head': '"Libre Baskerville Variable", Baskerville, Georgia, serif', '--font-body': '"Hanken Grotesk Variable", var(--font-sans)', '--r': '4px', '--rb': '4px', '--surface': '#ede3c8', '--ink': '#2a1b0d', '--body': '#574530', '--muted': '#6b573c', '--line': '#d3c29b', '--edge': '#b49c6c', '--err': '#9a2c1c', '--bar': '88px', '--logo': '64px' } },
  layers: { font: () => Promise.all([import('@fontsource-variable/gabarito'), import('@fontsource-variable/figtree')]), paper: '#dfe2fb', onLight: '#1b1b48', vars: { '--font-head': '"Gabarito Variable", var(--font-sans)', '--font-body': '"Figtree Variable", var(--font-sans)', '--r': '28px', '--surface': '#dfe2fb', '--ink': '#1b1b48', '--body': '#40416f', '--muted': '#55567f', '--line': '#bfc4ea', '--edge': '#9a9fd0', '--bar': '80px', '--logo': '56px' } },
  silk: { font: () => Promise.all([import('@fontsource/marcellus'), import('@fontsource-variable/figtree')]), dark: true, paper: '#0a2a21', tintColor: '#11392d', onLight: '#0a2a21', vars: { '--font-head': 'Marcellus, Georgia, serif', '--font-body': '"Figtree Variable", var(--font-sans)', '--r': '0px', '--rb': '0px', '--surface': '#0a2a21', '--ink': '#f3ead6', '--body': '#c9d0bf', '--muted': '#a9b7a6', '--line': '#24503f', '--edge': '#4d7763', '--err': '#ffab9c', '--bar': '80px', '--logo': '56px' } },
  noir: { font: () => import('@fontsource-variable/syne'), dark: true, vars: { '--font-head': '"Syne Variable", var(--font-sans)', '--r': '2px', '--rb': '2px', '--surface': '#0d0e12', '--ink': '#f4f3ef', '--body': '#bcbfc7', '--muted': '#9da1ab', '--line': '#2b2e36', '--edge': '#4a4e59', '--err': '#ff9c8f' } },
};
export const loadFonts = () => Object.values(THEME).forEach((t) => t.font?.());
const read = () => JSON.parse(sessionStorage.getItem('site-theme') || 'null')?.theme;
export const chooseDesign = (theme) => sessionStorage.setItem('site-theme', JSON.stringify({ theme }));
/** The Super Admin can look at another design with ?theme=noir. It changes only their own browser tab. */
export function withPreview(site) {
  const q = new URLSearchParams(window.location.search).get('theme'); if (q === 'off') sessionStorage.removeItem('site-theme'); else if (THEME[q]) sessionStorage.setItem('site-theme', JSON.stringify({ theme: q, p: new URLSearchParams(window.location.search).get('c')?.split('-') }));
  if (site.designs) { const d = site.designs.find((x) => x.key === read()); return !d || d.key === site.theme ? site : { ...site, theme: d.key, primaryColor: d.primary, secondaryColor: d.secondary }; }
  const v = JSON.parse(sessionStorage.getItem('site-theme') || 'null'); if (!v) return site; const ok = v.p?.length === 2 && v.p.every((c) => /^[0-9a-f]{6}$/i.test(c));
  return { ...site, theme: v.theme, preview: true, ...(ok && { primaryColor: `#${v.p[0]}`, secondaryColor: `#${v.p[1]}` }) };
}
export const AREA = { scalp: 'Scalp', forehead: 'Forehead', eyes: 'Eyes and brows', nose: 'Nose', face: 'Whole face', lips: 'Lips', chin: 'Chin', jaw: 'Jaw', neck: 'Neck', arms: 'Arms', underarms: 'Underarms', chest: 'Chest', back: 'Back', abdomen: 'Abdomen', bikini: 'Bikini', legs: 'Legs', feet: 'Feet', body: 'Full body' };
