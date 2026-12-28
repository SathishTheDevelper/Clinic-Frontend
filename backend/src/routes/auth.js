import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { config, originFor, isFreeHost } from '../config.js';
import { runAsTenant } from '../context.js';
import { audit, platformAudit } from '../lib/audit.js';
import { sendEmail } from '../lib/channels.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { AppError, badRequest, notFound, unauthorized } from '../lib/errors.js';
import { body, ok } from '../lib/http.js';
import { PLATFORM_ROLES } from '../lib/permissions.js';
import { email, password, z } from '../lib/schema.js';
import { endSession, issueRefresh, revokeUser, rotateRefresh, signAccess } from '../lib/tokens.js';
import { clinicAuth, loadSubscription, loginLimit, platformAuth, requireTenant } from '../middleware/index.js';
import { ClinicUser } from '../models/clinic.js';
import { PasswordReset, PlatformUser } from '../models/platform.js';
import { hashPassword } from '../services/provision.js';

export const auth = Router();
const FAKE_HASH = bcrypt.hashSync('not-a-real-password', 12);

// The address decides which login this is: admin.<domain> = platform, <clinic>.<domain> = that clinic.
const gate = (req, res, next) => (req.scope === 'platform' ? next() : req.scope === 'clinic' ? requireTenant(req, res, next) : next(notFound('Open your clinic’s own web address to log in')));
const inScope = (req, fn) => (req.scope === 'platform' ? fn(PlatformUser) : runAsTenant(req.tenant._id, () => fn(ClinicUser)));

async function profile(req, user) {
  if (req.scope === 'platform') return { scope: 'platform', user: { _id: user._id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword }, permissions: PLATFORM_ROLES[user.role] };
  const { sub, plan, features, usable } = await loadSubscription(req.tenant); const t = req.tenant;
  return {
    scope: 'clinic', user: { _id: user._id, name: user.name, email: user.email, role: user.roleId.name, roleKey: user.roleId.key, doctorId: user.doctorId, mustChangePassword: user.mustChangePassword }, permissions: user.roleId.permissions, features,
    clinic: { name: t.name, slug: t.slug, timezone: t.timezone, rooms: t.rooms.filter((r) => r.active), onlinePayments: Boolean(t.razorpay?.enabled) },
    subscription: sub && { status: sub.status, plan: plan?.name, trialEndsAt: sub.trialEndsAt, periodEnd: sub.periodEnd, graceEndsAt: sub.graceEndsAt, usable },
  };
}

auth.post('/login', loginLimit, gate, body(z.object({ email, password: z.string().min(1).max(200) })), async (req, res) => {
  const user = await inScope(req, (M) => { const q = M.findOne({ email: req.body.email, active: true }).select('+passwordHash'); return req.scope === 'clinic' ? q.populate('roleId') : q; });
  const match = await bcrypt.compare(req.body.password, user?.passwordHash || FAKE_HASH);
  if (user?.lockedUntil > new Date()) throw new AppError(429, 'Too many wrong passwords. Please try again in 15 minutes.', 'LOCKED');
  if (!user || !match) {
    if (user) await inScope(req, async (M) => {
      const u = await M.findOneAndUpdate({ _id: user._id }, { $inc: { failedLogins: 1 } }, { returnDocument: 'after' });
      if (u.failedLogins >= 5) await M.updateOne({ _id: user._id }, { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60000) });
    });
    throw unauthorized('Email or password is wrong');
  }
  await inScope(req, (M) => M.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } }));
  await issueRefresh(req, res, { scope: req.scope, userId: user._id, tenantId: req.tenant?._id });
  req.user = user;
  if (req.scope === 'platform') await platformAudit(req, 'login'); else await runAsTenant(req.tenant._id, () => audit(req, 'login', { entity: 'ClinicUser', id: user._id, summary: `${user.name} logged in` }));
  ok(res, { accessToken: signAccess(user, req.scope, req.tenant?._id), ...(await profile(req, user)) });
});

auth.post('/refresh', gate, async (req, res) => {
  const t = await rotateRefresh(req);
  if (t.scope !== req.scope || String(t.tenantId || '') !== String(req.tenant?._id || '')) throw unauthorized();
  const [user] = await Promise.all([inScope(req, (M) => { const q = M.findOne({ _id: t.userId, active: true }); return req.scope === 'clinic' ? q.populate('roleId') : q; }), req.tenant && loadSubscription(req.tenant)]);
  if (!user) throw unauthorized();
  await issueRefresh(req, res, { scope: t.scope, userId: t.userId, tenantId: t.tenantId, family: t.family });
  ok(res, { accessToken: signAccess(user, req.scope, req.tenant?._id), ...(await profile(req, user)) });
});

auth.post('/logout', async (req, res) => { await endSession(req, res); ok(res, { done: true }); });

const signedIn = (req, res, next) => (req.scope === 'platform' ? platformAuth(req, res, next) : requireTenant(req, res, (e) => (e ? next(e) : clinicAuth(req, res, next).catch(next))));
auth.get('/me', signedIn, async (req, res) => ok(res, await profile(req, req.user)));

auth.post('/change-password', signedIn, body(z.object({ current: z.string().max(200), password })), async (req, res) => {
  const user = await inScope(req, (M) => M.findById(req.user._id).select('+passwordHash'));
  if (!(await bcrypt.compare(req.body.current, user.passwordHash))) throw badRequest('Your current password is wrong');
  if (req.body.current === req.body.password) throw badRequest('Choose a new password');
  const passwordHash = await hashPassword(req.body.password);
  await inScope(req, (M) => M.updateOne({ _id: user._id }, { passwordHash, mustChangePassword: false }));
  await revokeUser(user._id); // closes every other device
  await issueRefresh(req, res, { scope: req.scope, userId: user._id, tenantId: req.tenant?._id });
  ok(res, { done: true });
});

auth.post('/forgot-password', loginLimit, gate, body(z.object({ email })), async (req, res) => {
  const user = await inScope(req, (M) => M.findOne({ email: req.body.email, active: true }).lean());
  if (user) {
    const token = randomToken();
    await PasswordReset.create({ hash: sha256(token), scope: req.scope, userId: user._id, tenantId: req.tenant?._id, expiresAt: new Date(Date.now() + 30 * 60000) });
    const pathHost = isFreeHost(config.rootDomain);
    const resetUrl = pathHost ? `${originFor(config.rootDomain)}${req.scope === 'clinic' && req.tenant ? `/${req.tenant.slug}` : ''}/admin/reset-password#${token}` : `${originFor(req.siteHost)}/admin/reset-password#${token}`;
    await sendEmail({ to: user.email, subject: 'Set a new password', text: `Hello ${user.name},\n\nOpen this link within 30 minutes to set a new password:\n${resetUrl}\n\nIf you did not ask for this, ignore this email.`, fromName: req.tenant?.name || 'ClinicOS' }).catch((e) => console.error('reset email:', e.message));
  }
  ok(res, { message: 'If this email has an account, a link is on its way.', ...(!config.smtp.host && { note: 'Email is not set up on this server yet, so no email can be sent.' }) });
});
auth.post('/reset-password', loginLimit, gate, body(z.object({ token: z.string().max(200), password })), async (req, res) => {
  const r = await PasswordReset.findOneAndUpdate({ hash: sha256(req.body.token), usedAt: null, expiresAt: { $gt: new Date() }, scope: req.scope, ...(req.tenant && { tenantId: req.tenant._id }) }, { usedAt: new Date() });
  if (!r) throw badRequest('This link is old or already used. Please ask for a new one.');
  const passwordHash = await hashPassword(req.body.password);
  await inScope(req, (M) => M.updateOne({ _id: r.userId }, { $set: { passwordHash, mustChangePassword: false, failedLogins: 0 }, $unset: { lockedUntil: 1 } }));
  await revokeUser(r.userId); ok(res, { done: true });
});
