// "Did this work for you?" reports from the Games site (trust plan, Phase 4).
//
// Each report says whether one of a game's profiles (EQ, controller, config file…) worked, plus optional
// context: platform, headphones and a short note. No IP address, user agent or other identifier is stored.
// Tallies are public (GET /api/games/feedback/summary); notes are private and never returned by the API.
//
// Writes go to MongoDB when it is connected and always to memory, so the API also works without a database
// (local dev and tests). The summary is read from MongoDB when connected, otherwise from memory.

import mongoose from 'mongoose';

export const FEEDBACK_PROFILES = ['audio', 'controller', 'console', 'config', 'sens'];
export const FEEDBACK_PLATFORMS = ['pc', 'ps5', 'xbox', 'other'];
export const FEEDBACK_LIMITS = { headphones: 80, note: 500 };

const memoryFeedback = [];

const gameFeedbackSchema = new mongoose.Schema(
  {
    gameId: { type: String, required: true, index: true, trim: true },
    profile: { type: String, required: true, enum: FEEDBACK_PROFILES },
    worked: { type: Boolean, required: true },
    platform: { type: String, enum: [...FEEDBACK_PLATFORMS, null], default: null },
    headphones: { type: String, default: null, maxlength: FEEDBACK_LIMITS.headphones },
    note: { type: String, default: null, maxlength: FEEDBACK_LIMITS.note },
  },
  { timestamps: true }
);

let GameFeedbackModel;
try {
  GameFeedbackModel = mongoose.model('GameFeedback');
} catch {
  GameFeedbackModel = mongoose.model('GameFeedback', gameFeedbackSchema);
}

const dbReady = () => mongoose.connection && mongoose.connection.readyState === 1;

export async function addGameFeedback(entry) {
  const record = { ...entry, createdAt: new Date() };
  memoryFeedback.push(record);
  if (dbReady()) {
    try {
      await GameFeedbackModel.create(entry);
    } catch (err) {
      console.warn('[GameFeedback] Database write failed, kept in memory only:', err.message);
    }
  }
  return record;
}

// { [gameId]: { [profile]: { worked, didNotWork } } }
function tally(rows) {
  const out = {};
  for (const r of rows) {
    const game = (out[r.gameId] ||= {});
    const p = (game[r.profile] ||= { worked: 0, didNotWork: 0 });
    if (r.worked) p.worked += r.count ?? 1;
    else p.didNotWork += r.count ?? 1;
  }
  return out;
}

export async function getGameFeedbackSummary() {
  if (dbReady()) {
    try {
      const rows = await GameFeedbackModel.aggregate([
        { $group: { _id: { gameId: '$gameId', profile: '$profile', worked: '$worked' }, count: { $sum: 1 } } },
      ]);
      return tally(rows.map((r) => ({ ...r._id, count: r.count })));
    } catch (err) {
      console.warn('[GameFeedback] Database read failed, using memory:', err.message);
    }
  }
  return tally(memoryFeedback);
}

// Tests only
export function __resetGameFeedbackMemory() {
  memoryFeedback.length = 0;
}
