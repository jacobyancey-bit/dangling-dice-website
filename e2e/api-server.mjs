// Starts the real API for Playwright with NO database and NO third-party credentials.
//
// The API loads .env and apps/api/.env with dotenv, which never overrides a variable that is already
// set. Defining these as empty strings first means the e2e run can't reach production MongoDB,
// Redis, Stripe or Discord even on a machine that has real credentials in those files.
// With NODE_ENV=test the API skips the database (models fall back to memory) and unrefs its
// listener, so the interval below keeps the process alive for Playwright's webServer.
const BLANK = [
  'MONGODB_URI',
  'MONGO_URI',
  'REDIS_URL',
  'REDIS_PUBLIC_URL',
  'R2_ACCOUNT_ID',
  'R2_BUCKET_NAME',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'DISCORD_WEBHOOK_URL',
  'BUTTONDOWN_API_KEY',
  'STAFF_SECRET',
  'TURNSTILE_SECRET_KEY',
  'RAPIDAPI_PROXY_SECRET',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
];
for (const k of BLANK) process.env[k] = '';

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '5000';
process.env.JWT_SECRET = 'e2e_only_secret';

await import('../apps/api/server.js');
setInterval(() => {}, 1 << 30);
