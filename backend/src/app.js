import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config, isFreeHost } from './config.js';
import { runAsTenant } from './context.js';
import { safeEqual } from './lib/crypto.js';
import { notFound, unauthorized } from './lib/errors.js';
import { openSigned, readFile } from './lib/storage.js';
import { clinicAuth, errorHandler, generalLimit, originAllowed, requireTenant, resolveHost } from './middleware/index.js';
import { WebsitePage, WebsiteSettings } from './models/clinic.js';
import { SubscriptionPlan } from './models/platform.js';
import { auth } from './routes/auth.js';
import { invoices, payments, refunds, subscriptions, tickets, webhooks } from './routes/billing.js';
import * as clinic from './routes/clinic.js';
import { gallery, notes, patients, prescriptions } from './routes/patients.js';
import { reports } from './routes/reports.js';
import { superadmin } from './routes/superadmin.js';
import { publicSite, websites } from './routes/website.js';
import { runJobs } from './services/jobs.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://checkout.razorpay.com'], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:', 'https://storage.googleapis.com'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'], frameSrc: ['https://api.razorpay.com', 'https://checkout.razorpay.com'], frameAncestors: ["'none'"], upgradeInsecureRequests: config.isProd ? [] : null } },
  referrerPolicy: { policy: 'same-origin' }, // on a free host, pictures are matched to a clinic by the page that asks for them
  crossOriginEmbedderPolicy: false, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));
app.use(compression());
/** Browsers may call the API only from ClinicOS addresses and verified clinic domains. */
app.use('/api', cors(async (req, cb) => {
  try { const o = req.headers.origin; let origin = false; if (o) origin = await originAllowed(new URL(o).hostname.toLowerCase()); cb(null, { origin, credentials: true, maxAge: 600 }); } catch { cb(null, { origin: false }); }
}));

const v1 = express.Router();
v1.get('/health', (_req, res) => { const up = mongoose.connection.readyState === 1; res.status(up ? 200 : 503).json({ success: up }); });
v1.use(generalLimit);
v1.use('/webhooks', webhooks); // before JSON parsing: signatures need the raw body
v1.use(express.json({ limit: '1mb' }), cookieParser(), (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
v1.post('/internal/jobs/run', async (req, res) => { if (!safeEqual(req.headers['x-jobs-secret'], config.jobsSecret)) throw unauthorized('Not allowed'); res.json({ success: true, data: await runJobs() }); });
v1.get('/files/:token', async (req, res) => { const f = openSigned(req.params.token); if (!f) throw notFound('This link has expired'); res.setHeader('Content-Type', f.mime); res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Content-Disposition', 'inline'); res.send(await readFile(f.key)); });
v1.get('/plans', async (_req, res) => res.json({ success: true, data: await SubscriptionPlan.find({ active: true }).sort('order').select('name code description monthlyPrice annualPrice trialDays features isCustom highlight').lean() }));
v1.use(resolveHost);
v1.use('/auth', auth);
v1.use('/superadmin', superadmin);
v1.use('/public', publicSite);

// Everything below: correct clinic address + a login of that clinic + inside that clinic's data lock.
const secure = express.Router(); secure.use(requireTenant, clinicAuth);
const routes = { patients, gallery, notes, prescriptions, invoices, payments, refunds, subscriptions, tickets, websites, reports, tenants: clinic.tenants, domains: clinic.domains, doctors: clinic.doctors, appointments: clinic.appointments, treatments: clinic.treatments, packages: clinic.packages, 'treatment-plans': clinic.plans, 'treatment-sessions': clinic.sessions, inventory: clinic.inventory, expenses: clinic.expenses, 'follow-ups': clinic.followups, staff: clinic.staff, roles: clinic.roles, notifications: clinic.notifications, audit: clinic.auditLog };
for (const [name, r] of Object.entries(routes)) secure.use(`/${name}`, r);
v1.use(secure);
v1.use((_req, _res) => { throw notFound('This API address does not exist'); });
app.use('/api/v1', v1);

/* One service: the backend also sends the web app. "npm run client" puts the built website in ./client. Clinic pages get their own title for search engines. */
const dist = ['../client', '../../frontend/dist'].map((d) => path.resolve(import.meta.dirname, d)).find((d) => fs.existsSync(path.join(d, 'index.html')));
if (dist) {
  // Read again when "npm run client" made a new website, so no restart is needed.
  const file = path.join(dist, 'index.html'); let html = ''; let made = 0;
  const page = () => { try { const t = fs.statSync(file).mtimeMs; if (t !== made) { html = fs.readFileSync(file, 'utf8'); made = t; } } catch { /* a build is running: keep the last page */ } return html; };
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, p) => { if (p.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.use('/assets', (_req, res) => res.status(404).type('text').send('Not found')); // a file of an older version: never answer with the page
  /** On a free host the clinic is the first part of the path: /avira/book is the page /book of avira. */
  const fromPath = (req, _res, next) => { const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, ''); req.freeHost = isFreeHost(host) ? host : ''; if (req.freeHost) { req.headers['x-clinic-slug'] = req.path.split('/')[1] || ''; delete req.headers.referer; } next(); };
  app.get(/^(?!\/api\/).*/, fromPath, resolveHost, async (req, res) => {
    let title = 'ClinicOS'; let description = 'Hair and skin clinic management software'; const clinic = req.scope === 'clinic' && req.tenant; const at = req.freeHost && clinic ? req.path.slice(req.tenant.slug.length + 1) || '/' : req.path; const scope = req.freeHost && !clinic && !/^\/admin(\/|$)/.test(at) ? 'root' : req.scope;
    const robots = scope === 'platform' || (scope === 'clinic' && (!clinic || /^\/(admin|pay)(\/|$)/.test(at))) ? '<meta name="robots" content="noindex">' : '';
    if (clinic) await runAsTenant(req.tenant._id, async () => { const [s, p] = await Promise.all([WebsiteSettings.findOne().lean(), WebsitePage.findOne({ type: at.startsWith('/blog/') ? 'blog' : 'page', slug: at.split('/').filter(Boolean).pop() || 'home', published: true }).lean()]); title = p?.seoTitle || (p && p.slug !== 'home' ? `${p.title} | ${req.tenant.name}` : s?.seoTitle || req.tenant.name); description = p?.seoDescription || p?.excerpt || s?.seoDescription || s?.tagline || ''; });
    // The website reads its own main address from here, so one build works on every domain.
    res.setHeader('Cache-Control', 'no-cache'); res.type('html').send(page().replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="clinicos-root" content="${esc(req.freeHost || config.rootDomain)}">${robots}`));
  });
}
app.use(errorHandler);
