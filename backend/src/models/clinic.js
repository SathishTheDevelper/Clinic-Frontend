import mongoose from 'mongoose';
import { clearsMemo } from '../lib/memo.js';
import { tenantPlugin } from './tenantPlugin.js';

const { Schema, model } = mongoose;
const Id = Schema.Types.ObjectId;
const ref = (name, required = false) => ({ type: Id, ref: name, required });
const money = { type: Number, default: 0, min: 0 }; // whole paise

/** Build a clinic model: tenant lock + timestamps + indexes that all start with tenantId. */
function clinic(name, fields, { indexes = [], unique = [], options = {} } = {}) {
  const s = new Schema(fields, { timestamps: true, ...options });
  s.plugin(tenantPlugin);
  if (['Role', 'WebsiteSettings'].includes(name)) s.plugin(clearsMemo);
  s.index({ tenantId: 1, createdAt: -1 });
  indexes.forEach((i) => s.index({ tenantId: 1, ...i }));
  unique.forEach(({ keys, when }) => s.index({ tenantId: 1, ...keys }, { unique: true, ...(when && { partialFilterExpression: when }) }));
  return model(name, s);
}

export const Role = clinic('Role', { key: { type: String, required: true }, name: { type: String, required: true }, permissions: [String], system: Boolean, locked: Boolean }, { unique: [{ keys: { key: 1 } }] });

export const ClinicUser = clinic('ClinicUser', {
  name: { type: String, required: true }, email: { type: String, required: true, lowercase: true, trim: true }, phone: String,
  passwordHash: { type: String, required: true, select: false }, roleId: ref('Role', true), doctorId: ref('Doctor'), designation: String,
  active: { type: Boolean, default: true }, mustChangePassword: { type: Boolean, default: false },
  failedLogins: { type: Number, default: 0 }, lockedUntil: Date, lastLoginAt: Date,
}, { unique: [{ keys: { email: 1 } }] });

export const Patient = clinic('Patient', {
  patientNo: { type: String, required: true }, firstName: { type: String, required: true, trim: true }, lastName: { type: String, trim: true, default: '' },
  phone: { type: String, required: true }, email: String, dob: Date, gender: { type: String, enum: ['Male', 'Female', 'Other', ''] },
  address: String, city: String, pincode: String, emergencyContact: { name: String, phone: String, relation: String },
  allergies: String, medicalHistory: String, currentMedications: String, // clinical: hidden without clinical.read
  status: { type: String, enum: ['Active', 'Inactive', 'Archived'], default: 'Active' }, source: { type: String, default: 'Walk-in' },
  archivedAt: Date, createdBy: String,
}, { indexes: [{ phone: 1 }, { status: 1, createdAt: -1 }, { firstName: 1 }], unique: [{ keys: { patientNo: 1 } }] });

export const PatientMedicalRecord = clinic('PatientMedicalRecord', {
  patientId: ref('Patient', true), type: { type: String, enum: ['Condition', 'Allergy', 'Surgery', 'Medication', 'Family History', 'Lab Result', 'Vitals', 'Other'], required: true },
  title: { type: String, required: true }, detail: String, recordedOn: { type: Date, default: Date.now }, recordedBy: String,
}, { indexes: [{ patientId: 1, recordedOn: -1 }] });

export const PatientConsent = clinic('PatientConsent', {
  patientId: ref('Patient', true), type: { type: String, enum: ['Data Processing', 'Treatment', 'Photography', 'Marketing Use of Photos', 'WhatsApp and Email Messages'], required: true },
  given: { type: Boolean, required: true }, method: { type: String, enum: ['Signed Form', 'Verbal', 'Online'], default: 'Signed Form' }, version: { type: String, default: '1.0' },
  text: String, givenAt: { type: Date, default: Date.now }, withdrawnAt: Date, recordedBy: String,
}, { indexes: [{ patientId: 1, type: 1, givenAt: -1 }] });

export const Doctor = clinic('Doctor', {
  name: { type: String, required: true }, specialization: String, qualification: String, registrationNo: String, experienceYears: Number,
  phone: String, email: String, consultationFee: money, bio: String, photoAssetId: ref('WebsiteAsset'), color: { type: String, default: '#16A6A0' },
  showOnWebsite: { type: Boolean, default: true }, active: { type: Boolean, default: true },
}, { indexes: [{ active: 1 }] });

export const DoctorSchedule = clinic('DoctorSchedule', {
  doctorId: ref('Doctor', true), slotMinutes: { type: Number, default: 30 },
  weekly: [{ _id: false, day: { type: Number, min: 0, max: 6 }, start: String, end: String }],
  leaves: [{ from: Date, to: Date, reason: String }],
}, { unique: [{ keys: { doctorId: 1 } }] });

export const APPOINTMENT_STATUS = ['Pending', 'Confirmed', 'Checked In', 'In Consultation', 'Completed', 'Cancelled', 'Rescheduled', 'No Show'];
export const Appointment = clinic('Appointment', {
  appointmentNo: { type: String, required: true }, patientId: ref('Patient', true), doctorId: ref('Doctor', true), treatmentId: ref('Treatment'), sessionId: ref('TreatmentSession'),
  type: { type: String, enum: ['Consultation', 'Treatment Session', 'Follow-up'], default: 'Consultation' }, roomId: Id,
  start: { type: Date, required: true }, end: { type: Date, required: true }, status: { type: String, enum: APPOINTMENT_STATUS, default: 'Pending' },
  source: { type: String, enum: ['Reception', 'Online', 'Phone', 'Follow-up'], default: 'Reception' }, note: String, cancelReason: String,
  history: [{ _id: false, at: { type: Date, default: Date.now }, by: String, status: String, from: Date, note: String }], checkedInAt: Date, completedAt: Date, createdBy: String, tracked: Boolean, // tracked: already looked at for treatment plans
}, { indexes: [{ start: 1, status: 1 }, { doctorId: 1, start: 1 }, { patientId: 1, start: -1 }], unique: [{ keys: { appointmentNo: 1 } }] });

/** One row per doctor/room per 5 minutes. The unique index makes double booking impossible, even at the same instant. */
export const BookingSlot = clinic('BookingSlot', { resource: { type: String, required: true }, at: { type: Date, required: true }, appointmentId: ref('Appointment', true) },
  { unique: [{ keys: { resource: 1, at: 1 } }], indexes: [{ appointmentId: 1 }] });

export const TreatmentCategory = clinic('TreatmentCategory', { name: { type: String, required: true }, kind: { type: String, enum: ['hair', 'skin'], required: true }, active: { type: Boolean, default: true } }, { unique: [{ keys: { name: 1 } }] });
export const Treatment = clinic('Treatment', {
  name: { type: String, required: true }, slug: String, kind: { type: String, enum: ['hair', 'skin'], required: true }, categoryId: ref('TreatmentCategory'),
  description: String, content: String, durationMinutes: { type: Number, default: 30 }, price: money, taxPercent: { type: Number, default: 0 }, defaultSessions: { type: Number, default: 1 },
  areas: [String], aftercare: String, imageAssetId: ref('WebsiteAsset'), showOnWebsite: { type: Boolean, default: true }, active: { type: Boolean, default: true },
}, { indexes: [{ kind: 1, active: 1 }], unique: [{ keys: { slug: 1 } }] });

export const TreatmentPackage = clinic('TreatmentPackage', {
  name: { type: String, required: true }, treatmentId: ref('Treatment', true), description: String, totalSessions: { type: Number, required: true, min: 1, max: 100 },
  price: money, discount: money, taxPercent: { type: Number, default: 0 }, validityDays: { type: Number, default: 365 }, sold: { type: Number, default: 0 },
  showOnWebsite: { type: Boolean, default: true }, active: { type: Boolean, default: true },
}, { indexes: [{ active: 1 }] });

const assessment = {
  _id: false, hairLossType: String, hairLossGrade: String, hairDensity: String, donorArea: String, scalpCondition: String, dandruff: String, scalpNotes: String,
  skinType: String, skinConcern: String, severity: String, affectedArea: String, lesions: String, skinNotes: String, durationOfProblem: String, previousTreatments: String,
};
export const TreatmentPlan = clinic('TreatmentPlan', {
  planNo: { type: String, required: true }, patientId: ref('Patient', true), treatmentId: ref('Treatment', true), kind: { type: String, enum: ['hair', 'skin'], required: true },
  packageId: ref('TreatmentPackage'), doctorId: ref('Doctor'), therapistId: ref('ClinicUser'), invoiceId: ref('Invoice'),
  assessment, diagnosis: String, recommendation: String, // clinical
  totalSessions: { type: Number, required: true, min: 1 }, completedSessions: { type: Number, default: 0 }, startDate: { type: Date, default: Date.now }, expiresAt: Date,
  status: { type: String, enum: ['Active', 'Completed', 'On Hold', 'Cancelled', 'Expired'], default: 'Active' }, createdBy: String,
  source: { type: String, enum: ['staff', 'booking', 'bill'], default: 'staff' }, // who started it: a person, a booked visit or a bill
}, { indexes: [{ patientId: 1 }, { kind: 1, status: 1 }, { doctorId: 1 }], unique: [{ keys: { planNo: 1 } }] });

export const TreatmentSession = clinic('TreatmentSession', {
  planId: ref('TreatmentPlan', true), patientId: ref('Patient', true), treatmentId: ref('Treatment', true), kind: String, number: { type: Number, required: true },
  doctorId: ref('Doctor'), therapistId: ref('ClinicUser'), appointmentId: ref('Appointment'), scheduledAt: Date, completedAt: Date, completedBy: String,
  status: { type: String, enum: ['Not Scheduled', 'Scheduled', 'Completed', 'Cancelled'], default: 'Not Scheduled' },
  procedureNotes: String, reaction: String, parameters: String, // clinical
  consumables: [{ _id: false, itemId: ref('InventoryItem'), name: String, quantity: Number }],
}, { indexes: [{ patientId: 1 }, { therapistId: 1, status: 1 }, { status: 1, scheduledAt: 1 }], unique: [{ keys: { planId: 1, number: 1 } }] });

export const ClinicalNote = clinic('ClinicalNote', {
  patientId: ref('Patient', true), appointmentId: ref('Appointment'), planId: ref('TreatmentPlan'), doctorId: ref('Doctor'),
  type: { type: String, enum: ['Consultation', 'Progress', 'Procedure', 'Follow-up'], default: 'Consultation' },
  complaint: String, examination: String, assessment, diagnosis: String, recommendation: String, followUpOn: Date, authorId: ref('ClinicUser'), authorName: String,
}, { indexes: [{ patientId: 1, createdAt: -1 }] });

export const PatientImage = clinic('PatientImage', {
  patientId: ref('Patient', true), planId: ref('TreatmentPlan'), sessionId: ref('TreatmentSession'), kind: { type: String, enum: ['Before', 'During', 'After', 'Document'], required: true },
  title: String, takenOn: { type: Date, default: Date.now }, bodyArea: String, storageKey: { type: String, required: true, select: false }, mime: String, size: Number, uploadedBy: String,
}, { indexes: [{ patientId: 1, kind: 1, takenOn: -1 }] });

export const Prescription = clinic('Prescription', {
  prescriptionNo: { type: String, required: true }, patientId: ref('Patient', true), doctorId: ref('Doctor', true), appointmentId: ref('Appointment'), diagnosis: String,
  medicines: [{ _id: false, name: { type: String, required: true }, dosage: String, frequency: String, duration: String, instructions: String }], advice: String, followUpOn: Date, createdBy: String,
}, { indexes: [{ patientId: 1, createdAt: -1 }], unique: [{ keys: { prescriptionNo: 1 } }] });

export const Invoice = clinic('Invoice', {
  invoiceNo: { type: String, required: true }, patientId: ref('Patient', true), planId: ref('TreatmentPlan'), appointmentId: ref('Appointment'), date: { type: Date, default: Date.now }, dueDate: Date,
  items: [{ _id: false, description: { type: String, required: true }, treatmentId: ref('Treatment'), packageId: ref('TreatmentPackage'), quantity: { type: Number, default: 1, min: 1 }, unitPrice: money, discount: money, taxPercent: { type: Number, default: 0 }, tax: money, total: money }],
  subtotal: money, discount: money, tax: money, total: money, paid: money, refunded: money,
  status: { type: String, enum: ['Unpaid', 'Partially Paid', 'Paid', 'Refunded', 'Cancelled'], default: 'Unpaid' }, notes: String, createdBy: String, cancelReason: String, tracked: Boolean,
}, { indexes: [{ patientId: 1 }, { status: 1, date: -1 }, { date: -1 }], unique: [{ keys: { invoiceNo: 1 } }] });

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Online', 'Bank Transfer'];
export const Payment = clinic('Payment', {
  receiptNo: { type: String, required: true }, patientId: ref('Patient', true), amount: { type: Number, required: true, min: 1 }, method: { type: String, enum: PAYMENT_METHODS, required: true },
  allocations: [{ _id: false, invoiceId: ref('Invoice'), amount: money }], unallocated: money, refunded: money,
  reference: String, note: String, paidAt: { type: Date, default: Date.now }, gatewayOrderId: String, gatewayPaymentId: String, idempotencyKey: String, receivedBy: String,
}, { indexes: [{ paidAt: -1 }, { patientId: 1 }, { 'allocations.invoiceId': 1 }], unique: [
  { keys: { receiptNo: 1 } }, { keys: { gatewayPaymentId: 1 }, when: { gatewayPaymentId: { $type: 'string' } } }, { keys: { idempotencyKey: 1 }, when: { idempotencyKey: { $type: 'string' } } }] });

/** An online payment we asked Razorpay for. Links the gateway order back to our invoice. */
export const PaymentOrder = clinic('PaymentOrder', { invoiceId: ref('Invoice', true), patientId: ref('Patient', true), amount: money, gatewayOrderId: { type: String, required: true }, status: { type: String, enum: ['Created', 'Paid', 'Failed'], default: 'Created' }, error: String },
  { unique: [{ keys: { gatewayOrderId: 1 } }] });

export const Refund = clinic('Refund', {
  refundNo: { type: String, required: true }, paymentId: ref('Payment', true), invoiceId: ref('Invoice'), patientId: ref('Patient', true), amount: { type: Number, required: true, min: 1 }, method: String, reason: { type: String, required: true },
  status: { type: String, enum: ['Processing', 'Completed', 'Failed'], default: 'Completed' }, gatewayRefundId: String, error: String, refundedAt: { type: Date, default: Date.now }, refundedBy: String,
}, { indexes: [{ refundedAt: -1 }, { patientId: 1 }], unique: [{ keys: { refundNo: 1 } }] });

export const InventoryItem = clinic('InventoryItem', { name: { type: String, required: true }, sku: String, category: String, unit: { type: String, default: 'pcs' }, quantity: { type: Number, default: 0, min: 0 }, reorderLevel: { type: Number, default: 0 }, costPrice: money, supplier: String, expiryDate: Date, active: { type: Boolean, default: true } },
  { unique: [{ keys: { sku: 1 }, when: { sku: { $type: 'string' } } }], indexes: [{ name: 1 }] });
export const StockMovement = clinic('StockMovement', { itemId: ref('InventoryItem', true), type: { type: String, enum: ['Purchase', 'Used', 'Damaged', 'Returned', 'Correction'], required: true }, quantity: { type: Number, required: true }, balance: Number, note: String, sessionId: ref('TreatmentSession'), by: String }, { indexes: [{ itemId: 1, createdAt: -1 }] });
export const Expense = clinic('Expense', { date: { type: Date, required: true }, category: { type: String, required: true }, description: String, amount: { type: Number, required: true, min: 1 }, method: { type: String, default: 'Cash' }, vendor: String, createdBy: String }, { indexes: [{ date: -1 }] });

export const FollowUp = clinic('FollowUp', { patientId: ref('Patient', true), doctorId: ref('Doctor'), planId: ref('TreatmentPlan'), dueOn: { type: Date, required: true }, reason: String, status: { type: String, enum: ['Pending', 'Contacted', 'Booked', 'Completed', 'Cancelled'], default: 'Pending' }, outcome: String, appointmentId: ref('Appointment'), createdBy: String }, { indexes: [{ status: 1, dueOn: 1 }, { patientId: 1 }] });

export const Notification = clinic('Notification', {
  channel: { type: String, enum: ['email', 'whatsapp', 'in_app'], required: true }, trigger: { type: String, required: true }, patientId: ref('Patient'), to: String, subject: String, body: String, params: [String], template: String, link: String,
  status: { type: String, enum: ['Queued', 'Sending', 'Sent', 'Failed', 'Skipped', 'Unread', 'Read'], default: 'Queued' }, attempts: { type: Number, default: 0 }, error: String, sendAfter: { type: Date, default: Date.now }, sentAt: Date, dedupeKey: String,
}, { indexes: [{ channel: 1, status: 1, createdAt: -1 }], unique: [{ keys: { dedupeKey: 1 }, when: { dedupeKey: { $type: 'string' } } }] });
export const NotificationTemplate = clinic('NotificationTemplate', { trigger: { type: String, required: true }, name: String, email: { type: Boolean, default: true }, whatsapp: { type: Boolean, default: false }, inApp: { type: Boolean, default: false }, subject: String, body: String, whatsappTemplate: String, hoursBefore: Number }, { unique: [{ keys: { trigger: 1 } }] });

export const WebsiteAsset = clinic('WebsiteAsset', { title: String, usage: { type: String, enum: ['Logo', 'Banner', 'Gallery', 'Content', 'Doctor', 'Treatment'], default: 'Content' }, storageKey: { type: String, required: true, select: false }, mime: String, size: Number, showInGallery: { type: Boolean, default: false } });
export const WebsiteSettings = clinic('WebsiteSettings', {
  published: { type: Boolean, default: true }, tagline: String, logoAssetId: ref('WebsiteAsset'), bannerAssetId: ref('WebsiteAsset'), primaryColor: { type: String, default: '#033956' }, secondaryColor: { type: String, default: '#16A6A0' },
  phone: String, whatsapp: String, email: String, address: String, mapUrl: String, hours: String, social: { facebook: String, instagram: String, youtube: String, linkedin: String }, seoTitle: String, seoDescription: String,
}, { unique: [{ keys: {} }] });
export const WebsitePage = clinic('WebsitePage', {
  type: { type: String, enum: ['page', 'blog'], default: 'page' }, slug: { type: String, required: true }, title: { type: String, required: true }, excerpt: String, coverAssetId: ref('WebsiteAsset'),
  sections: [Schema.Types.Mixed], draft: [Schema.Types.Mixed], hasDraft: Boolean, published: { type: Boolean, default: false }, publishedAt: Date, seoTitle: String, seoDescription: String, system: Boolean, inMenu: { type: Boolean, default: false }, order: { type: Number, default: 0 }, updatedBy: String,
}, { unique: [{ keys: { type: 1, slug: 1 } }], options: { minimize: false } });
export const Enquiry = clinic('Enquiry', { name: { type: String, required: true }, phone: { type: String, required: true }, email: String, message: String, status: { type: String, enum: ['New', 'Contacted', 'Converted', 'Closed'], default: 'New' }, note: String, patientId: ref('Patient') }, { indexes: [{ status: 1 }] });
export const Review = clinic('Review', { name: { type: String, required: true }, rating: { type: Number, min: 1, max: 5, required: true }, text: { type: String, required: true }, treatment: String, source: { type: String, default: 'Clinic' }, approved: { type: Boolean, default: false } }, { indexes: [{ approved: 1 }] });
export const ClinicAuditLog = clinic('ClinicAuditLog', { userId: Id, userName: String, action: { type: String, required: true }, entity: String, entityId: String, patientId: Id, summary: String, clinical: Boolean, ip: String }, { indexes: [{ patientId: 1, createdAt: -1 }, { action: 1 }], options: { timestamps: { createdAt: true, updatedAt: false } } });
