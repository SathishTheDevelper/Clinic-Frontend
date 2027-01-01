/** Writes each page as ready HTML, so Google and link previews can read it without running JavaScript. */
import fs from 'node:fs';
import path from 'node:path';
import { missing, site } from './site.config.js';
import { PAGES, render } from './dist-ssr/server.js';

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const base = site.siteUrl.replace(/\/$/, '');
const shell = fs.readFileSync('dist/index.html', 'utf8');
for (const [url, { title, description, file, hidden }] of Object.entries(PAGES)) {
  const head = [
    `<meta name="description" content="${esc(description)}" />`,
    ...(hidden ? ['<meta name="robots" content="noindex" />'] : [
      '<meta property="og:type" content="website" />', `<meta property="og:title" content="${esc(title)}" />`, `<meta property="og:description" content="${esc(description)}" />`,
      ...(base ? [`<link rel="canonical" href="${base}${url}" />`, `<meta property="og:url" content="${base}${url}" />`, `<meta property="og:image" content="${base}/share.jpg" />`, '<meta name="twitter:card" content="summary_large_image" />'] : []),
    ]),
  ].join('\n    ');
  const out = path.join('dist', file); fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, shell.replace(/<title>.*<\/title>/, () => `<title>${esc(title)}</title>`).replace('<!--head-->', () => head).replace('<div id="root"><!--app-->', () => `<div id="root" data-page="${url}">${render(url)}`));
  console.log(`page  ${file}`);
}
fs.rmSync('dist-ssr', { recursive: true });
const left = missing(); if (left.length) console.log(`\nStill to fill in (site.config.js):\n${left.map((x) => `  - ${x}`).join('\n')}`);
