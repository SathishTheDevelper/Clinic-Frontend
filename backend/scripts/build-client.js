/** Builds the website and puts it in ./client, so the backend can send it. The website's code is expected next to this folder.
 *    npm run client                       uses ../../frontend
 *    npm run client -- /path/to/website   another place */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const web = path.resolve(process.argv[2] || path.join(import.meta.dirname, '../../frontend')); const out = path.join(import.meta.dirname, '../client');
if (!fs.existsSync(path.join(web, 'vite.config.js'))) { console.error(`The website code was not found in ${web}`); process.exit(1); }
const run = (...a) => { const r = spawnSync('npm', a, { cwd: web, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, VITE_API_URL: '' } }); if (r.status) process.exit(r.status); };
if (!fs.existsSync(path.join(web, 'node_modules'))) run('ci'); run('run', 'build', '--', '--outDir', out, '--emptyOutDir');
console.log('\nReady. The website is in ./client. "npm start" now sends the website and the API together.');
