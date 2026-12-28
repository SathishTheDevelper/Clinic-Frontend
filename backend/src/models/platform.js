import mongoose from 'mongoose';
import { clearsMemo } from '../lib/memo.js';
const { Schema, model } = mongoose;
const Id = Schema.Types.ObjectId;
const opt = { timestamps: true };
const money = { type: Number, default: 0, min: 0 }; // always whole paise

const tenant = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  clinicType: { type: String, enum: ['Hair', 'Dermatology', 'Skin', 'Aesthetic', 'Cosmetology', 'Hair and Skin'], default: 'Hair and Skin' },
  owner: { name: String, phone: String, email: String },
  phone: String, email: String,
  address: { line1: String, line2: String, city: String, state: String, pincode: String },
  gstin: String,
  siteTheme: { type: String, default: 'classic' }, designPicker: { type: Boolean, default: false },
  timezone: { type: String, default: 'Asia/Kolkata' },
  status: { type: String, enum: ['Active', 'Suspended'], default: 'Active', index: true },
  suspendedReason: String,
  featuresAdded: [String], featuresRemoved: [String],
  rooms: [{ name: { type: String, required: true }, active: { type: Boolean, default: true } }],
  invoice: { prefix: { type: String, default: 'INV' }, footer: String, defaultTaxPercent: { type: Number, default: 0 } },
  booking: { onlineEnabled: { type: Boolean, default: true }, autoConfirm: { type: Boolean, default: false }, maxDaysAhead: { type: Number, default: 60 }, minHoursBefore: { type: Number, default: 2 } },
  retention: { inactiveYears: { type: Number, default: 7 } },
  razorpay: { keyId: String, keySecretEnc: { type: String, select: false }, webhookSecretEnc: { type: String, select: false }, enabled: { type: Boolean, default: false } },
  whatsapp: { phoneNumberId: String, tokenEnc: { type: String, select: false }, enabled: { type: Boolean, default: false } },
  emailEnabled: { type: Boolean, default: true },
}, opt);

const platformUser = new Schema({
  name: { type: String, required: true }, email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['super_admin', 'support', 'billing'], default: 'support' },
  active: { type: Boolean, default: true }, mustChangePassword: { type: Boolean, default: false },
  failedLogins: { type: Number, default: 0 }, lockedUntil: Date, lastLoginAt: Date,
}, opt);

const subscriptionPlan = new Schema({
  code: { type: String, required: true, unique: true }, name: { type: String, required: true }, description: String,
  monthlyPrice: money, annualPrice: money, trialDays: { type: Number, default: 14 },
  features: [String], isCustom: { type: Boolean, default: false }, highlight: Boolean,
  active: { type: Boolean, default: true }, order: { type: Number, default: 0 },
}, opt);

const subscription = new Schema({
  tenantId: { type: Id, ref: 'Tenant', required: true, unique: true },
  planId: { type: Id, ref: 'SubscriptionPlan', required: true },
  cycle: { type: String, enum: ['monthly', 'annual'], default: 'monthly' },
  price: money, // price of one cycle for this clinic, frozen when they subscribed
  status: { type: String, enum: ['Trial', 'Active', 'Past Due', 'Expired', 'Cancelled'], default: 'Trial', index: true },
  trialEndsAt: Date, periodStart: Date, periodEnd: { type: Date, index: true }, graceEndsAt: Date,
  cancelAtPeriodEnd: { type: Boolean, default: false }, cancelledAt: Date, cancelReason: String,
  nextPlanId: { type: Id, ref: 'SubscriptionPlan' }, nextCycle: String,
  history: [{ at: { type: Date, default: Date.now }, event: String, note: String }],
}, opt);

const platformInvoice = new Schema({
  tenantId: { type: Id, ref: 'Tenant', required: true, index: true }, number: { type: String, unique: true, required: true },
  type: { type: String, enum: ['New', 'Renewal', 'Upgrade', 'Manual'], required: true },
  planId: { type: Id, ref: 'SubscriptionPlan', required: true }, cycle: String,
  amount: money, discount: money, credit: money, taxPercent: { type: Number, default: 0 }, tax: money, total: money,
  couponCode: String, status: { type: String, enum: ['Pending', 'Paid', 'Failed', 'Void'], default: 'Pending', index: true },
  dueAt: Date, paidAt: Date, periodStart: Date, periodEnd: Date, gatewayOrderId: { type: String, index: true }, lastError: String,
}, opt);

const platformPayment = new Schema({
  tenantId: { type: Id, ref: 'Tenant', required: true, index: true }, invoiceId: { type: Id, ref: 'PlatformInvoice', required: true },
  amount: money, method: { type: String, enum: ['Razorpay', 'Bank Transfer', 'UPI', 'Cash', 'Cheque'], required: true },
  status: { type: String, enum: ['Success', 'Failed'], required: true, index: true },
  gatewayPaymentId: String, reference: String, error: String, recordedBy: String, paidAt: { type: Date, default: Date.now },
}, opt);
platformPayment.index({ gatewayPaymentId: 1, status: 1 }, { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: 'string' } } });

const domain = new Schema({
  host: { type: String, required: true, unique: true, lowercase: true }, tenantId: { type: Id, ref: 'Tenant', required: true, index: true },
  type: { type: String, enum: ['subdomain', 'custom'], default: 'subdomain' },
  verified: { type: Boolean, default: false }, verifyToken: String, verifiedAt: Date, active: { type: Boolean, default: true },
}, opt);

const featureModule = new Schema({ key: { type: String, unique: true, required: true }, name: String, description: String, enabled: { type: Boolean, default: true } }, opt);

const supportTicket = new Schema({
  tenantId: { type: Id, ref: 'Tenant', required: true, index: true }, number: { type: String, unique: true, required: true }, subject: { type: String, required: true },
  priority: { type: String, enum: ['Low', 'Normal', 'High', 'Urgent'], default: 'Normal' },
  status: { type: String, enum: ['Open', 'In Progress', 'Waiting for Clinic', 'Resolved', 'Closed'], default: 'Open', index: true },
  createdBy: String, assignedTo: { type: Id, ref: 'PlatformUser' },
  messages: [{ from: { type: String, enum: ['clinic', 'platform'] }, name: String, text: String, at: { type: Date, default: Date.now } }],
}, opt);

const platformAuditLog = new Schema({
  userId: Id, userName: String, action: { type: String, required: true, index: true }, tenantId: { type: Id, ref: 'Tenant', index: true }, entity: String, entityId: String, detail: Schema.Types.Mixed, ip: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
platformAuditLog.index({ createdAt: -1 });

const coupon = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true }, percentOff: { type: Number, min: 0, max: 100, default: 0 }, amountOff: money,
  plans: [String], cycle: { type: String, enum: ['any', 'monthly', 'annual'], default: 'any' }, maxUses: Number, used: { type: Number, default: 0 }, validTill: Date, active: { type: Boolean, default: true },
}, opt);

const platformSettings = new Schema({
  _id: { type: String, default: 'main' }, companyName: { type: String, default: 'ClinicOS' }, supportEmail: String, supportPhone: String, gstin: String, address: String,
  gstPercent: { type: Number, default: 0 }, graceDays: { type: Number, default: 7 }, renewalNoticeDays: { type: Number, default: 7 }, announcement: String, themesOff: [String],
}, opt);

const counter = new Schema({ _id: String, value: { type: Number, default: 0 } });
const webhookEvent = new Schema({ _id: String, source: String, at: { type: Date, default: Date.now, expires: '90d' } });

const refreshToken = new Schema({
  hash: { type: String, unique: true, required: true }, family: { type: String, required: true, index: true },
  scope: { type: String, enum: ['clinic', 'platform'], required: true }, userId: { type: Id, required: true, index: true }, tenantId: Id,
  usedAt: Date, revokedAt: Date, expiresAt: { type: Date, required: true, expires: 0 }, ip: String, agent: String,
}, opt);
const passwordReset = new Schema({ hash: { type: String, unique: true }, scope: String, userId: Id, tenantId: Id, usedAt: Date, expiresAt: { type: Date, expires: 0 } });

for (const s of [tenant, subscriptionPlan, subscription, domain, featureModule]) s.plugin(clearsMemo);
export const Tenant = model('Tenant', tenant);
export const PlatformUser = model('PlatformUser', platformUser);
export const SubscriptionPlan = model('SubscriptionPlan', subscriptionPlan);
export const Subscription = model('Subscription', subscription);
export const PlatformInvoice = model('PlatformInvoice', platformInvoice);
export const PlatformPayment = model('PlatformPayment', platformPayment);
export const Domain = model('Domain', domain);
export const FeatureModule = model('FeatureModule', featureModule);
export const SupportTicket = model('SupportTicket', supportTicket);
export const PlatformAuditLog = model('PlatformAuditLog', platformAuditLog);
export const Coupon = model('Coupon', coupon);
export const PlatformSettings = model('PlatformSettings', platformSettings);
export const Counter = model('Counter', counter);
export const WebhookEvent = model('WebhookEvent', webhookEvent);
export const RefreshToken = model('RefreshToken', refreshToken);
export const PasswordReset = model('PasswordReset', passwordReset);

export async function nextNumber(key, prefix, session, width = 5) {
  const c = await Counter.findOneAndUpdate({ _id: key }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after', session });
  return `${prefix}-${String(c.value).padStart(width, '0')}`;
}
