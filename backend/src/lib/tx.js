import mongoose from 'mongoose';
/** Run in one database transaction: everything is saved, or nothing. Safe to retry. */
export async function tx(fn) {
  const session = await mongoose.startSession();
  try { let out; await session.withTransaction(async () => { out = await fn(session); }); return out; } finally { await session.endSession(); }
}
