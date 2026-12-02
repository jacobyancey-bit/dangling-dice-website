/**
 * Render copies the live service's environment, database and keys included, into its pull request
 * previews. A preview must not touch any of it: this blanks every variable a preview doesn't need.
 * server.js imports it first, before dotenv (which never replaces a variable that is set) and before any
 * module reads its settings. It does nothing on the live service or on a developer's machine.
 */
const KEEP = /^(PATH|HOME|USER|LANG|TZ|PWD|SHELL|TMPDIR|PORT|NODE_.*|npm_.*|RENDER|RENDER_(EXTERNAL|GIT|SERVICE|INSTANCE|DISCOVERY)_[A-Z_]+|IS_PULL_REQUEST|TRUST_PROXY)$/i;

export function isPreviewEnv(env) {
  return env.IS_PULL_REQUEST === 'true' || (env.RENDER === 'true' && !!env.RENDER_GIT_BRANCH && env.RENDER_GIT_BRANCH !== 'main');
}

/** Blanks a preview's variables in place. Returns whether this is a preview. */
export function stripPreviewEnv(env, secret) {
  if (!isPreviewEnv(env)) return false;
  for (const key of Object.keys(env)) if (!KEEP.test(key)) env[key] = '';
  for (const key of ['MONGODB_URI', 'MONGO_URI', 'REDIS_URL', 'REDIS_PUBLIC_URL']) env[key] = '';
  env.JWT_SECRET = secret;
  return true;
}

export const IS_PREVIEW = stripPreviewEnv(process.env, crypto.randomUUID());
