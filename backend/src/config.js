import 'dotenv/config';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function secret(name, min = 32) {
  const value = env[name];
  if (!value || value.length < min) throw new Error(`${name} is missing or shorter than ${min} characters`);
  return value;
}

export const config = {
  isProd,
  env: env.NODE_ENV || 'development',
  port: Number(env.PORT || 7100),
  mongoUri: env.MONGODB_URI,
  rootDomain: (env.ROOT_DOMAIN || 'localhost').toLowerCase(),
  apiHost: (env.API_HOST || 'api.localhost').toLowerCase(),
  originPort: env.APP_ORIGIN_PORT || '',
  trustProxy: Number(env.TRUST_PROXY || 0),
  jwtSecret: secret('JWT_ACCESS_SECRET'),
  fileSecret: secret('FILE_URL_SECRET'),
  encryptionKey: Buffer.from(secret('DATA_ENCRYPTION_KEY', 64), 'hex'),
  jobsSecret: secret('JOBS_SECRET'),
  accessMinutes: Number(env.ACCESS_TOKEN_MINUTES || 15),
  refreshDays: Number(env.REFRESH_TOKEN_DAYS || 14),
  storage: { driver: env.STORAGE_DRIVER || 'local', dir: env.LOCAL_STORAGE_DIR || './storage', bucket: env.GCS_BUCKET },
  smtp: { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.MAIL_FROM || 'ClinicOS <no-reply@clinicos.com>' },
  razorpay: {
    base: isProd ? 'https://api.razorpay.com' : env.RAZORPAY_API_BASE || 'https://api.razorpay.com',
    keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  },
  whatsappBase: isProd ? 'https://graph.facebook.com/v21.0' : env.WHATSAPP_API_BASE || 'https://graph.facebook.com/v21.0',
  runWorker: env.RUN_WORKER === '1',
};

if (config.encryptionKey.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must be 64 hex characters');
if (!config.mongoUri) throw new Error('MONGODB_URI is missing');
if (isProd && config.storage.driver !== 'gcs') throw new Error('Production must use STORAGE_DRIVER=gcs (private bucket)');

/** Free hosts (Cloud Run, Render and others) certify only one address, so there clinics open as /clinic-name on it. */
export const isFreeHost = (host) => /\.(run\.app|onrender\.com|netlify\.app|vercel\.app)$/.test(host);
/** Public address of a clinic or panel host, for links in emails. */
export const originFor = (host) => `${isProd ? 'https' : 'http'}://${host}${config.originPort ? `:${config.originPort}` : ''}`;
