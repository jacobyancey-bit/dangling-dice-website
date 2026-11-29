/**
 * One-off cleanup: removes placeholder demo entries and the retired media converter from an
 * existing database. Seed files no longer create them, but databases seeded earlier still hold them.
 *
 *   node scripts/remove-demo-content.js           # dry run: lists what would be deleted
 *   node scripts/remove-demo-content.js --apply   # deletes them
 *
 * Reads MONGODB_URI from apps/api/.env.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import DevShowcase from '../models/DevShowcase.js';
import Item from '../models/Item.js';

dotenv.config();

const APPLY = process.argv.includes('--apply');

// Placeholder showcase apps with invented authors, plus showcase entries for the retired converter
const SHOWCASE_FILTER = {
  $or: [
    { title: { $in: ['ClipCraft Viral Caption Studio', 'ThumbnailForge A/B Tester', 'MongoInspector Pro', 'BeatForge WebAudio Stem Player', 'Dangling Dice Media Converter'] } },
    { authorName: { $in: ['ViralMaker Community', 'PixelCraft Dev', 'DevOps Guild', 'Indie Audio Hacker'] } },
    { appUrl: /media\.dangling-dice-studios\.com/i },
  ],
};

// Catalog items that point at the retired media converter
const ITEM_FILTER = {
  $or: [{ mediaUrl: /media\.dangling-dice-studios\.com/i }, { liveUrl: /media\.dangling-dice-studios\.com/i }, { title: /Media Converter/i }],
};

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(process.env.MONGODB_URI);

  const showcase = await DevShowcase.find(SHOWCASE_FILTER).select('title authorName').lean();
  const items = await Item.find(ITEM_FILTER).select('title').lean();

  console.log(`Showcase entries to remove (${showcase.length}):`);
  showcase.forEach((d) => console.log(`  - ${d.title} (${d.authorName})`));
  console.log(`Catalog items to remove (${items.length}):`);
  items.forEach((d) => console.log(`  - ${d.title}`));

  if (APPLY) {
    const a = await DevShowcase.deleteMany(SHOWCASE_FILTER);
    const b = await Item.deleteMany(ITEM_FILTER);
    console.log(`Deleted ${a.deletedCount} showcase entries and ${b.deletedCount} catalog items.`);
  } else {
    console.log('Dry run only. Re-run with --apply to delete.');
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
