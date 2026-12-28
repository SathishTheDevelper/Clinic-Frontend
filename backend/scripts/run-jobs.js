import mongoose from 'mongoose';
import { connect } from '../src/db.js';
import { runJobs } from '../src/services/jobs.js';
await connect(); console.log(JSON.stringify(await runJobs())); await mongoose.disconnect();
