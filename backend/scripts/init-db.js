/** One time only: turn on the replica set that transactions need. */
import mongoose from 'mongoose';
const c = await mongoose.createConnection('mongodb://127.0.0.1:27117/admin?directConnection=true').asPromise();
try { await c.db.admin().command({ replSetInitiate: { _id: 'clinicos', members: [{ _id: 0, host: '127.0.0.1:27117' }] } }); console.log('Database ready.'); } catch (e) { if (e.codeName === 'AlreadyInitialized') console.log('Already set up.'); else throw e; }
await c.close();
