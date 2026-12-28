import { ClinicAuditLog } from '../models/clinic.js';
import { PlatformAuditLog } from '../models/platform.js';

/** Clinic activity. `clinical: true` hides the row from people without medical access. */
export const audit = (req, action, { entity, id, patientId, summary, clinical = false } = {}) =>
  ClinicAuditLog.create({ userId: req.user?._id, userName: req.user?.name || 'Website visitor', action, entity, entityId: id && String(id), patientId, summary, clinical, ip: req.ip });

export const platformAudit = (req, action, { tenantId, entity, id, detail } = {}) =>
  PlatformAuditLog.create({ userId: req.user?._id, userName: req.user?.name || 'System', action, tenantId, entity, entityId: id && String(id), detail, ip: req.ip });
