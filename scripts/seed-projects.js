/**
 * Seed & Upsert Script: Connects completed studio & developer projects into MongoDB.
 * Idempotently updates or inserts projects in Item and DevShowcase collections.
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PROJECTS_TO_SEED } from './seed-data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../apps/api/.env') });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('❌ MONGODB_URI is not defined in environment files.');
  process.exit(1);
}

async function seed() {
  console.log('🔄 Connecting to MongoDB Atlas...');
  const conn = await mongoose.connect(MONGODB_URI);
  const db = conn.connection.db;

  const adminUser = await db.collection('users').findOne({ role: 'admin' });
  const adminId = adminUser ? adminUser._id : new mongoose.Types.ObjectId();
  console.log(`👤 Using Admin Creator ID: ${adminId}`);

  console.log('📦 Upserting completed projects into `items` collection...');
  let itemsUpserted = 0;
  for (const proj of PROJECTS_TO_SEED) {
    const filter = { title: proj.title };
    const doc = {
      user: adminId,
      title: proj.title,
      description: proj.description,
      category: proj.category,
      tags: proj.tags,
      isTool: proj.isTool,
      toolType: proj.toolType,
      price: proj.price,
      isFeatured: proj.isFeatured,
      isAvailable: proj.isAvailable,
      liveUrl: proj.liveUrl,
      mediaUrl: proj.mediaUrl,
      imageUrl: proj.imageUrl,
      updatedAt: new Date(),
    };

    const res = await db.collection('items').updateOne(
      filter,
      { $set: doc, $setOnInsert: { createdAt: new Date() } },
      { upsert: true }
    );
    if (res.upsertedCount > 0 || res.modifiedCount > 0) {
      itemsUpserted++;
    }
    console.log(`  ✅ Item: ${proj.title}`);
  }

  console.log('🌟 Upserting hero projects into `devshowcases` collection...');
  let showcasesUpserted = 0;
  for (const proj of PROJECTS_TO_SEED) {
    if (!proj.showcase) continue;
    const filter = { title: proj.title };
    const doc = {
      title: proj.title,
      tagline: proj.showcase.tagline,
      description: proj.description,
      appUrl: proj.showcase.appUrl,
      githubUrl: proj.showcase.githubUrl,
      imageUrl: 'https://dangling-dice-studios.com/images/banner.jpg',
      authorName: proj.showcase.authorName,
      authorSocial: proj.showcase.authorSocial,
      category: proj.showcase.category,
      categoryGroup: proj.showcase.categoryGroup,
      status: proj.showcase.status,
      techStack: proj.showcase.techStack,
      updatedAt: new Date(),
    };

    const res = await db.collection('devshowcases').updateOne(
      filter,
      { $set: doc, $setOnInsert: { createdAt: new Date(), votes: 0, views: 0 } },
      { upsert: true }
    );
    if (res.upsertedCount > 0 || res.modifiedCount > 0) {
      showcasesUpserted++;
    }
    console.log(`  ⭐ Showcase: ${proj.title}`);
  }

  console.log(`\n🎉 Success! Upserted ${itemsUpserted} items and ${showcasesUpserted} showcases.`);
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Seeding failed:', err);
  process.exit(1);
});
