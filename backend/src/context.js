import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Who the current request is for. Clinic models refuse to run without it,
 * so a forgotten filter fails loudly instead of leaking another clinic's data.
 */
const als = new AsyncLocalStorage();

export const currentContext = () => als.getStore();

// `await fn()` inside the context matters: Mongoose queries only run when awaited.
export const runAsTenant = (tenantId, fn) => als.run({ tenantId: String(tenantId) }, async () => await fn());
export const runAsSystem = (fn) => als.run({ system: true }, async () => await fn());

/** Express helpers: keep the rest of the request inside the tenant's context. */
export const enterTenant = (tenantId, next) => als.run({ tenantId: String(tenantId) }, next);
export const rebindTenant = (req, _res, next) => enterTenant(req.tenant._id, next);
