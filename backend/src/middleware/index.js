import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { config, isFreeHost } from '../config.js';
import { enterTenant, runAsTenant } from '../context.js';
import { entitlements } from '../lib/features.js';
import { cached } from '../lib/memo.js';
import { AppError, badRequest, forbidden, notFound, paymentRequired, unauthorized } from '../lib/errors.js';
import { platformCan } from '../lib/permissions.js';
import { verifyAccess } from '../lib/tokens.js';
import { ClinicUser, Role } from '../models/clinic.js';
import { Domain, FeatureModule, PlatformUser, Subscription, Tenant } from '../models/platform.js';

const hostOnly = (h) => String(h || '').toLowerCase().replace(/:\d+$/, '');
const SHORT = 15000;
const tenantBySlug = (slug) => cached(`slug:${slug}`, SHORT, () => Tenant.findOne({ slug }).lean());
const tenantById = (id) => cached(`tid:${id}`, SHORT, () => Tenant.findById(id).lean());
const domainByHost = (host) => cached(`dom:${host}`, SHORT, () => Domain.findOne({ host, verified: true, active: true }).lean());
export const originAllowed = async (host) => host === config.rootDomain || host === `www.${config.rootDomain}` || host === `admin.${config.rootDomain}` || Boolean(await domainByHost(host));

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const pathClinics = isFreeHost(config.rootDomain);
const clinicSlugOf = (req) => {
  const header = String(req.headers['x-clinic-slug'] || '').toLowerCase();
  if (SLUG.test(header)) return header;
  try { const first = new URL(req.headers.referer || '').pathname.split('/').filter(Boolean)[0] || ''; if (SLUG.test(first) && first !== 'admin') return first; } catch { /* no clinic in the referer */ }
  return '';
};

/** Which site was opened? Only the verified domain table decides the clinic; nothing in the body or query can. */
export async function resolveHost(req, _res, next) {
  let host = hostOnly(req.headers.host);
  // When the website and API are on different addresses, the browser Origin is the clinic/admin site.
  if (req.headers.origin) { try { const originHost = new URL(req.headers.origin).hostname.toLowerCase(); if (originHost && originHost !== host) host = originHost; } catch { /* keep request host */ } }
  else if (host === config.apiHost && req.headers['x-forwarded-host']) host = hostOnly(req.headers['x-forwarded-host']);
  req.siteHost = host;
  if (host === `admin.${config.rootDomain}`) { req.scope = 'platform'; return next(); }
  const singleHost = host === config.rootDomain || host === `www.${config.rootDomain}` || (isFreeHost(host) && host !== config.apiHost);
  if (singleHost) {
    const slug = (pathClinics || isFreeHost(host)) ? clinicSlugOf(req) : '';
    if (slug) { req.tenant = await tenantBySlug(slug); if (req.tenant) { req.scope = 'clinic'; req.siteHost = `${slug}.${config.rootDomain}`; return next(); } }
    req.scope = 'platform'; return next();
  }
  if (host === config.apiHost) {
    const slug = clinicSlugOf(req);
    if (slug) { req.tenant = await tenantBySlug(slug); if (req.tenant) { req.scope = 'clinic'; req.siteHost = `${slug}.${config.rootDomain}`; return next(); } }
    // The live website proxies /api here, so a request with no clinic name is the Super Admin site.
    req.scope = pathClinics || isFreeHost(config.apiHost) ? 'platform' : 'root';
    return next();
  }
  const domain = await domainByHost(host);
  if (domain) { req.tenant = await tenantById(domain.tenantId); req.scope = 'clinic'; }
  else if (host.endsWith(`.${config.rootDomain}`)) { const slug = host.slice(0, -(config.rootDomain.length + 1)); if (SLUG.test(slug)) { req.tenant = await tenantBySlug(slug); if (req.tenant) req.scope = 'clinic'; } }
  next();
}

export function requireTenant(req, _res, next) {
  if (!req.tenant) throw notFound('This clinic address does not exist');
  if (req.tenant.status === 'Suspended') throw new AppError(403, 'This clinic account is suspended. Please contact ClinicOS support.', 'SUSPENDED');
  enterTenant(req.tenant._id, next);
}

const bearer = (req) => { const h = req.headers.authorization; if (!h?.startsWith('Bearer ')) throw unauthorized(); return verifyAccess(h.slice(7)); };

export async function loadSubscription(tenant) {
  return cached(`sub:${tenant._id}`, SHORT, async () => {
    const [sub, disabled] = await Promise.all([Subscription.findOne({ tenantId: tenant._id }).populate('planId nextPlanId').lean(), FeatureModule.find({ enabled: false }).distinct('key')]);
    const plan = sub?.planId;
    return { sub, plan, features: entitlements(tenant, plan).filter((f) => !disabled.includes(f)), usable: Boolean(sub && ['Trial', 'Active', 'Past Due'].includes(sub.status)) };
  });
}

export async function clinicAuth(req, _res, next) {
  const t = bearer(req);
  // The token must belong to the clinic whose address was opened.
  if (t.scope !== 'clinic' || t.tid !== String(req.tenant._id)) throw unauthorized('Please log in to this clinic');
  // The person is always read again, so a removed login stops at once. The role and plan rarely change.
  const [user, pack] = await Promise.all([runAsTenant(req.tenant._id, () => ClinicUser.findOne({ _id: t.sub, active: true }).lean()), loadSubscription(req.tenant)]);
  if (user) user.roleId = await cached(`role:${req.tenant._id}:${user.roleId}`, SHORT, () => runAsTenant(req.tenant._id, () => Role.findById(user.roleId).lean()));
  if (!user?.roleId) throw unauthorized();
  req.user = user; req.permissions = new Set(user.roleId.permissions);
  Object.assign(req, pack);
  if (user.mustChangePassword && !req.originalUrl.includes('/auth/')) throw new AppError(403, 'Please set your own password first', 'PASSWORD_CHANGE_REQUIRED');
  const reading = req.method === 'GET';
  if (!req.usable && !reading && !/\/(auth|subscriptions)\b/.test(req.originalUrl)) throw paymentRequired('Your ClinicOS plan has ended. You can view your data; renew to make changes.', 'SUBSCRIPTION_EXPIRED');
  enterTenant(req.tenant._id, next);
}

export async function platformAuth(req, _res, next) {
  const t = bearer(req);
  if (t.scope !== 'platform' || req.scope !== 'platform') throw unauthorized();
  req.user = await PlatformUser.findOne({ _id: t.sub, active: true }).lean();
  if (!req.user) throw unauthorized();
  if (req.user.mustChangePassword && !req.originalUrl.includes('/auth/')) throw new AppError(403, 'Please set your own password first', 'PASSWORD_CHANGE_REQUIRED');
  next();
}

export const can = (...any) => (req, _res, next) => { if (!any.some((p) => req.permissions.has(p))) throw forbidden(); next(); };
export const pcan = (p) => (req, _res, next) => { if (!platformCan(req.user, p)) throw forbidden(); next(); };
export const feature = (key) => (req, _res, next) => { if (!req.features.includes(key)) throw paymentRequired('Your plan does not include this. Please upgrade.', 'FEATURE_NOT_IN_PLAN'); next(); };

const limit = (windowMs, max, message, extra) => rateLimit({ windowMs, limit: max, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message } }, ...extra });
export const generalLimit = limit(60000, 600, 'Too many requests. Please wait a minute.');
export const loginLimit = limit(15 * 60000, 20, 'Too many login attempts. Please wait 15 minutes.', { skipSuccessfulRequests: true });
export const publicFormLimit = limit(60 * 60000, 20, 'Too many requests from this network. Please call the clinic.', { skipFailedRequests: true });

const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }).single('file');
export const upload = (req, res, next) => uploader(req, res, (e) => {
  if (e) return next(badRequest(e.code === 'LIMIT_FILE_SIZE' ? 'File is too big (10 MB maximum)' : 'Could not read the file'));
  if (!req.file) return next(badRequest('Please choose a file'));
  enterTenant(req.tenant._id, next); // the upload stream can lose the clinic context
});

export function errorHandler(err, req, res, _next) {
  let e = err;
  if (err.name === 'ValidationError') e = badRequest(Object.values(err.errors)[0]?.message || 'Invalid data');
  else if (err.name === 'CastError') e = badRequest('Invalid value');
  else if (err.code === 11000) e = new AppError(409, 'This record already exists', 'DUPLICATE', { fields: Object.keys(err.keyPattern || {}).filter((k) => k !== 'tenantId') });
  else if (err.type === 'entity.parse.failed') e = badRequest('Invalid JSON');
  else if (err.type === 'entity.too.large') e = new AppError(413, 'Request is too big', 'TOO_LARGE');
  const status = e.status >= 400 && e.status < 600 ? e.status : 500;
  if (status >= 500) console.error(JSON.stringify({ severity: 'ERROR', message: err.message, path: req.originalUrl.split('?')[0], method: req.method, tenant: req.tenant?.slug, stack: err.stack }));
  const hide = status === 500 || !e.status;
  res.status(status).json({ success: false, error: { code: hide ? 'SERVER_ERROR' : e.code || 'ERROR', message: hide ? 'Something went wrong. Please try again.' : e.message, ...(e.details && !hide && { details: e.details }) } });
}
