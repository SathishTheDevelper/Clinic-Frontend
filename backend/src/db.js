import mongoose from 'mongoose';
import { config } from './config.js';
import './models/clinic.js';
import './models/platform.js';

export async function connect(uri = config.mongoUri) {
  mongoose.set('strictQuery', 'throw'); mongoose.set('sanitizeFilter', false);
  await mongoose.connect(uri, { maxPoolSize: 20, minPoolSize: 5, /* open and ready, so a busy page does not wait for new connections */ serverSelectionTimeoutMS: 10000, autoIndex: false });
  // The double-booking and duplicate-payment protection are unique indexes, so do not start without them.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
}
