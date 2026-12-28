import mongoose from 'mongoose';
import { app } from './app.js';
import { config } from './config.js';
import { connect } from './db.js';
import { startWorker } from './services/jobs.js';
import { ensurePlatform } from './services/provision.js';

await connect(); await ensurePlatform();
// Express gives listen errors to this callback too. Stop then, or a second copy would keep running reminders.
const server = app.listen(config.port, (e) => {
  if (e) { console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Is ClinicOS already running?` : e.message); process.exit(1); }
  console.log(`ClinicOS API on port ${config.port} (${config.env})`); if (config.runWorker) startWorker();
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(async () => { await mongoose.disconnect(); process.exit(0); }); setTimeout(() => process.exit(1), 9000).unref(); });
