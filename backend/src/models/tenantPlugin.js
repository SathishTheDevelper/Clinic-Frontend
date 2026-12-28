import mongoose from 'mongoose';
import { currentContext } from '../context.js';
import { AppError, badRequest } from '../lib/errors.js';

const QUERY_OPS = ['countDocuments', 'deleteMany', 'deleteOne', 'distinct', 'find', 'findOne', 'findOneAndDelete',
  'findOneAndReplace', 'findOneAndUpdate', 'replaceOne', 'updateMany', 'updateOne'];
const isolationError = (m) => new AppError(500, m, 'TENANT_ISOLATION');

function activeTenant(what) {
  const ctx = currentContext();
  if (ctx?.system) return null;
  if (!ctx?.tenantId) throw isolationError(`${what} was called without a clinic context`);
  return ctx.tenantId;
}

async function checkRefs(doc, schema, session) {
  for (const [path, type] of Object.entries(schema.paths)) {
    if (type.schema && Array.isArray(doc.get ? doc.get(path) : doc[path])) {
      for (const item of (doc.get ? doc.get(path) : doc[path])) if (item?.get) await checkRefs(item, type.schema, session);
      continue;
    }
    const ref = type.options?.ref;
    if (!ref || !doc.isModified(path)) continue;
    const Model = mongoose.models[ref];
    if (!Model?.schema.path('tenantId')) continue;
    const value = doc.get(path);
    if (value && !(await Model.exists({ _id: value }).session(session))) throw badRequest(`${path}: record not found in this clinic`);
  }
}

/**
 * Tenant lock for every clinic collection.
 *  - each query, update, delete and aggregation is forced onto the current clinic
 *  - new documents are stamped with the current clinic; the stamp can never change
 *  - links to other records are checked to belong to the same clinic
 *  - with no clinic in context the call throws
 */
export function tenantPlugin(schema) {
  schema.add({ tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, immutable: true } });

  schema.pre(QUERY_OPS, { query: true, document: false }, function lock() {
    const tenantId = activeTenant(`${this.model.modelName}.${this.op}`);
    if (!tenantId) return;
    const asked = this.getFilter().tenantId;
    if (asked && String(asked) !== tenantId) throw isolationError('Query asked for another clinic');
    const update = this.getUpdate?.();
    if (update && !Array.isArray(update)) for (const part of [update, update.$set, update.$setOnInsert, update.$unset, update.$rename]) {
      if (part && 'tenantId' in part && String(part.tenantId) !== tenantId) throw isolationError('tenantId cannot be changed');
    }
    this.where({ tenantId: new mongoose.Types.ObjectId(tenantId) });
  });

  schema.pre('aggregate', function lock() {
    const tenantId = activeTenant('aggregate');
    if (!tenantId) return;
    if (/"\$(lookup|graphLookup|unionWith|out|merge)"/.test(JSON.stringify(this.pipeline()))) throw isolationError('This aggregation stage is not allowed on clinic data');
    this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } });
  });

  schema.pre('validate', function stamp() {
    const tenantId = activeTenant('save');
    if (!tenantId) return;
    if (this.isNew && !this.tenantId) this.tenantId = tenantId;
    if (String(this.tenantId) !== tenantId) throw isolationError('Document belongs to another clinic');
  });
  schema.pre('save', async function links() {
    if (!currentContext()?.system) await checkRefs(this, schema, this.$session());
  });
  schema.pre('insertMany', function stamp(...args) {
    const docs = args.find((a) => Array.isArray(a)) || [];
    const tenantId = activeTenant('insertMany');
    if (!tenantId) return;
    for (const d of docs) {
      if (d.tenantId && String(d.tenantId) !== tenantId) throw isolationError('Document belongs to another clinic');
      d.tenantId = tenantId;
    }
  });
  schema.pre(['bulkWrite', 'estimatedDocumentCount'], () => { throw isolationError('This operation is not allowed on clinic data'); });
}
