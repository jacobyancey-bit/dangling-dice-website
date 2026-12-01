/**
 * One-time, idempotent migration: renames the seeded Tutor Calculator catalog Item
 * from "Tutor Math Solver — Smart Android Mathematical Assistant" to
 * "Tutor Calculator — Smart Android Mathematical Assistant".
 *
 * Matches ONLY by the record's stable natural key (category + Google Play package URL),
 * never by title alone, and optionally pins to an explicit --id=<ObjectId>. Refuses to
 * write if more than one document matches.
 *
 * Usage (from apps/api):
 *   node scripts/rename-tutor-item.js                  # dry run (default, prints before & after)
 *   node scripts/rename-tutor-item.js --dry-run        # explicit dry run
 *   node scripts/rename-tutor-item.js --apply          # applies the update to MONGODB_URI
 *   node scripts/rename-tutor-item.js --id=<ObjectId>  # pin to a specific _id
 *   node scripts/rename-tutor-item.js --fixture        # dry-run demo against local dev fixture (no DB)
 *
 * Reads MONGODB_URI from apps/api/.env (or process.env.MONGODB_URI).
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Item from '../models/Item.js';

export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.danglingdicestudios.aicalculator';
export const NEW_TITLE = 'Tutor Calculator — Smart Android Mathematical Assistant';

export function buildFilter(explicitId = null) {
  const filter = {
    category: 'Mobile Apps',
    mediaUrl: PLAY_STORE_URL,
  };
  if (explicitId) {
    filter._id = explicitId;
  }
  return filter;
}

export function planMigration(matches) {
  if (matches.length === 0) {
    return { status: 'not_found', message: 'No matching Item record found. Nothing to update.' };
  }
  if (matches.length > 1) {
    const ids = matches.map((m) => String(m._id)).join(', ');
    return {
      status: 'ambiguous',
      message: `Expected 1 matching Item record, found ${matches.length} (_id: ${ids}). Pass --id=<ObjectId> to target one.`,
    };
  }

  const record = matches[0];
  if (record.title === NEW_TITLE) {
    return {
      status: 'noop',
      record,
      message: `Record ${record._id} already has title "${NEW_TITLE}". No changes needed.`,
    };
  }

  const after = { ...record, title: NEW_TITLE };
  return {
    status: 'update',
    before: record,
    after,
    message: `Will update Item ${record._id} title.`,
  };
}

function parseArgs(argv) {
  const apply = argv.includes('--apply') && !argv.includes('--dry-run');
  const fixture = argv.includes('--fixture');
  const idArg = argv.find((a) => a.startsWith('--id='));
  const explicitId = idArg ? idArg.slice('--id='.length).trim() : null;
  return { apply, fixture, explicitId };
}

async function main() {
  dotenv.config();
  const { apply, fixture, explicitId } = parseArgs(process.argv.slice(2));

  if (fixture) {
    const devRecord = {
      _id: '660000000000000000000001',
      title: 'Tutor Math Solver — Smart Android Mathematical Assistant',
      category: 'Mobile Apps',
      mediaUrl: PLAY_STORE_URL,
    };
    const plan = planMigration([devRecord]);
    console.log('[fixture dry-run] Filter:', JSON.stringify(buildFilter(explicitId)));
    console.log('[fixture dry-run] BEFORE:', JSON.stringify(plan.before, null, 2));
    console.log('[fixture dry-run] AFTER: ', JSON.stringify(plan.after, null, 2));
    console.log('[fixture dry-run] Second run idempotency check:', planMigration([plan.after]).message);
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set');
  }

  const filter = buildFilter(explicitId);
  await mongoose.connect(process.env.MONGODB_URI);

  try {
    const matches = await Item.find(filter)
      .select('_id title category mediaUrl')
      .lean();

    const plan = planMigration(matches);
    if (plan.status === 'ambiguous' || plan.status === 'not_found') {
      console.error(plan.message);
      process.exitCode = 1;
      return;
    }
    if (plan.status === 'noop') {
      console.log(plan.message);
      return;
    }

    console.log('BEFORE:', JSON.stringify(plan.before, null, 2));
    console.log('AFTER: ', JSON.stringify(plan.after, null, 2));

    if (apply) {
      const res = await Item.updateOne(
        { _id: plan.before._id, mediaUrl: PLAY_STORE_URL },
        { $set: { title: NEW_TITLE } }
      );
      console.log(`Applied: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
    } else {
      console.log('Dry run only (no database writes). Re-run with --apply to update.');
    }
  } finally {
    await mongoose.disconnect();
  }
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  main().catch(async (err) => {
    console.error(err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
