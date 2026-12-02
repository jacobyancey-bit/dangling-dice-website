#!/usr/bin/env node
/**
 * Uploads built packs (.cache/instruments/out) to R2. Reads R2_ACCOUNT_ID and the R2_PACKS_* variables
 * from the environment or apps/api/.env; never prints them.
 *
 *   node scripts/publish-instruments.mjs [id ...]
 *
 * Published versions are immutable (browsers cache them for a year): a pack whose manifest is already
 * on R2 with different content is refused. Raise its `version` in instrument-recipes.mjs instead.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'apps/api/package.json'));
require('dotenv').config({ path: path.join(ROOT, 'apps/api/.env') });
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');

const need = (name) => {
  if (!process.env[name]) {
    console.error(`${name} is not set`);
    process.exit(1);
  }
  return process.env[name];
};
const Bucket = need('R2_PACKS_BUCKET');
const client = new S3Client({
  region: 'auto',
  endpoint: `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: need('R2_PACKS_ACCESS_KEY_ID'), secretAccessKey: need('R2_PACKS_SECRET_ACCESS_KEY') },
});
const TYPES = { '.json': 'application/json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.sf2': 'application/octet-stream', '.sf3': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
const OUT = path.join(ROOT, '.cache/instruments/out');

const missing = (e) => e.$metadata?.httpStatusCode === 404;

async function put(key, file) {
  const Body = fs.readFileSync(file);
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
    if (head.ContentLength === Body.length) return false;
    throw new Error(`${key} is already published with another size; raise the version`);
  } catch (e) {
    if (!missing(e)) throw e;
  }
  await client.send(new PutObjectCommand({ Bucket, Key: key, Body, ContentType: TYPES[path.extname(file)], CacheControl: 'public, max-age=31536000, immutable' }));
  return true;
}

const wanted = process.argv.slice(2);
for (const id of fs.readdirSync(OUT).filter((d) => !wanted.length || wanted.includes(d))) {
  for (const version of fs.readdirSync(path.join(OUT, id))) {
    const dir = path.join(OUT, id, version);
    const prefix = `packs/${id}/${version}`;
    const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
      .map((d) => path.relative(dir, path.join(d.parentPath, d.name)).replaceAll('\\', '/'));
    const manifest = files.includes('manifest.json') ? fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8') : null;
    if (manifest) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: `${prefix}/manifest.json` }));
        if ((await res.Body.transformToString()) !== manifest) throw new Error(`${prefix} is already published with another manifest; raise the version`);
      } catch (e) {
        if (!missing(e)) throw e;
      }
    }
    // The manifest goes last: until it exists nothing can ask for the pack
    const queue = files.filter((f) => f !== 'manifest.json');
    let sent = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let f; (f = queue.pop());) if (await put(`${prefix}/${f}`, path.join(dir, f))) sent++;
    }));
    if (manifest && (await put(`${prefix}/manifest.json`, path.join(dir, 'manifest.json')))) sent++;
    console.log(`${prefix}: ${sent} uploaded, ${files.length - sent} already there`);
  }
}
