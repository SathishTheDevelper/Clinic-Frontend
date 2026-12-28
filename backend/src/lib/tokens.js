import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { RefreshToken } from '../models/platform.js';
import { randomToken, sha256 } from './crypto.js';
import { unauthorized } from './errors.js';

const COOKIE = 'cos_refresh';
const cookieOptions = { httpOnly: true, secure: config.isProd, sameSite: 'strict', path: '/api/v1/auth' };

export const signAccess = (user, scope, tenantId) => jwt.sign({ sub: String(user._id), scope, ...(tenantId && { tid: String(tenantId) }) }, config.jwtSecret, { expiresIn: `${config.accessMinutes}m`, issuer: 'clinicos', algorithm: 'HS256' });
export function verifyAccess(token) {
  try { return jwt.verify(token, config.jwtSecret, { issuer: 'clinicos', algorithms: ['HS256'] }); } catch { throw unauthorized('Your session has expired'); }
}

export async function issueRefresh(req, res, { scope, userId, tenantId, family = crypto.randomUUID() }) {
  const token = randomToken(48);
  const expiresAt = new Date(Date.now() + config.refreshDays * 86400000);
  await RefreshToken.create({ hash: sha256(token), family, scope, userId, tenantId, expiresAt, ip: req.ip, agent: String(req.headers['user-agent'] || '').slice(0, 200) });
  res.cookie(COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

/** Each refresh token works once. If an old one shows up again it was copied, so the whole login is closed. */
export async function rotateRefresh(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) throw unauthorized();
  const hash = sha256(token);
  const found = await RefreshToken.findOneAndUpdate({ hash, usedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
  if (found) return found;
  const old = await RefreshToken.findOne({ hash });
  // Two tabs refreshing in the same few seconds is normal, not theft.
  if (old?.usedAt && !old.revokedAt && Date.now() - old.usedAt < 10000) return old;
  if (old) await RefreshToken.updateMany({ family: old.family }, { revokedAt: new Date() });
  throw unauthorized();
}
export async function endSession(req, res) {
  const token = req.cookies?.[COOKIE];
  if (token) { const t = await RefreshToken.findOne({ hash: sha256(token) }); if (t) await RefreshToken.updateMany({ family: t.family }, { revokedAt: new Date() }); }
  res.clearCookie(COOKIE, cookieOptions);
}
export const revokeUser = (userId) => RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
