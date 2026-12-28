/** Create the first Super Admin. You type the password yourself; it is not shown or saved anywhere else.
 *  Usage: npm run create-superadmin */
import readline from 'node:readline/promises';
import mongoose from 'mongoose';
import { connect } from '../src/db.js';
import { email as emailRule, password as passwordRule } from '../src/lib/schema.js';
import { PlatformUser } from '../src/models/platform.js';
import { ensurePlatform, hashPassword } from '../src/services/provision.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const name = process.env.SUPERADMIN_NAME || (await rl.question('Name: ')); const email = emailRule.parse(process.env.SUPERADMIN_EMAIL || (await rl.question('Email: ')));
const password = process.env.SUPERADMIN_PASSWORD || (await rl.question('Password (10+ characters, letters and numbers): ')); rl.close();
passwordRule.parse(password); await connect(); await ensurePlatform();
if (await PlatformUser.exists({ email })) console.log('This email already has a Super Admin login. Nothing changed.');
else { await PlatformUser.create({ name, email, role: 'super_admin', passwordHash: await hashPassword(password) }); console.log('Super Admin created.'); }
await mongoose.disconnect();
