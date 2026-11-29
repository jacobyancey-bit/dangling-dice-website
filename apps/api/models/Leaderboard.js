import mongoose from 'mongoose';

// In-memory score store fallback for tests / offline mode
const memoryScores = [];

const leaderboardSchema = new mongoose.Schema(
  {
    gameId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    playerName: {
      type: String,
      required: true,
      trim: true,
      maxLength: 32,
    },
    score: {
      type: Number,
      required: true,
      index: true,
    },
    level: {
      type: Number,
      default: 1,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Client-reported scores can't be proven server-side, so nothing is stored as verified
    verified: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

let LeaderboardModel;
try {
  LeaderboardModel = mongoose.model('Leaderboard');
} catch {
  LeaderboardModel = mongoose.model('Leaderboard', leaderboardSchema);
}

export const SCORE_LIMITS = {
  maxScore: 1_000_000_000,
  maxLevel: 10_000,
  maxNameLength: 32,
  maxMetadataBytes: 2048,
};

/**
 * Returns a message describing what is wrong with a score submission, or null when it is acceptable.
 * This can't prove a score is real; it rejects values no honest client would send.
 */
export function validateScoreSubmission(body) {
  if (!body || typeof body !== 'object') return 'Request body must be a JSON object.';
  const { gameId, playerName, score, level, metadata } = body;
  if (typeof gameId !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(gameId.trim())) {
    return 'gameId must be 1-40 letters, numbers, "-" or "_".';
  }
  if (typeof playerName !== 'string') return 'playerName is required.';
  const name = playerName.trim();
  if (!name || name.length > SCORE_LIMITS.maxNameLength || /[\u0000-\u001f<>]/.test(name)) {
    return `playerName must be 1-${SCORE_LIMITS.maxNameLength} characters with no control characters or < >.`;
  }
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > SCORE_LIMITS.maxScore) {
    return `score must be a whole number from 0 to ${SCORE_LIMITS.maxScore}.`;
  }
  if (level !== undefined && (!Number.isInteger(level) || level < 1 || level > SCORE_LIMITS.maxLevel)) {
    return `level must be a whole number from 1 to ${SCORE_LIMITS.maxLevel}.`;
  }
  if (metadata !== undefined) {
    if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
      return 'metadata must be an object.';
    }
    if (Buffer.byteLength(JSON.stringify(metadata)) > SCORE_LIMITS.maxMetadataBytes) {
      return `metadata must be at most ${SCORE_LIMITS.maxMetadataBytes} bytes.`;
    }
  }
  return null;
}

/**
 * Save new high score entry. Call validateScoreSubmission first.
 */
export async function recordScore({ gameId, playerName, score, level = 1, metadata = {} }) {
  const entry = {
    id: `sc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    gameId: String(gameId).toLowerCase().trim(),
    playerName: String(playerName).trim().slice(0, 32),
    score: Number(score) || 0,
    level: Number(level) || 1,
    metadata,
    verified: false,
    createdAt: new Date(),
  };

  memoryScores.push(entry);

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const created = await LeaderboardModel.create(entry);
      return created.toObject();
    } catch {
      // fallback
    }
  }

  return entry;
}

/**
 * Fetch top scores for gameId with pagination and ranking
 */
export async function getTopScores({ gameId, limit = 20, offset = 0 }) {
  const cleanId = String(gameId).toLowerCase().trim();
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const safeOffset = Math.max(0, Number(offset) || 0);

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const count = await LeaderboardModel.countDocuments({ gameId: cleanId });
      const docs = await LeaderboardModel.find({ gameId: cleanId })
        .sort({ score: -1, createdAt: 1 })
        .skip(safeOffset)
        .limit(safeLimit)
        .lean();

      const ranked = docs.map((doc, idx) => ({
        rank: safeOffset + idx + 1,
        id: doc._id,
        playerName: doc.playerName,
        score: doc.score,
        level: doc.level,
        verified: doc.verified === true,
        metadata: doc.metadata,
        createdAt: doc.createdAt,
      }));

      return {
        gameId: cleanId,
        totalEntries: count,
        offset: safeOffset,
        limit: safeLimit,
        leaderboard: ranked,
      };
    } catch {
      // fallback
    }
  }

  // Memory fallback
  const filtered = memoryScores
    .filter((s) => s.gameId === cleanId)
    .sort((a, b) => b.score - a.score || a.createdAt - b.createdAt);

  const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map((doc, idx) => ({
    rank: safeOffset + idx + 1,
    id: doc.id,
    playerName: doc.playerName,
    score: doc.score,
    level: doc.level,
    verified: doc.verified === true,
    metadata: doc.metadata,
    createdAt: doc.createdAt,
  }));

  return {
    gameId: cleanId,
    totalEntries: filtered.length,
    offset: safeOffset,
    limit: safeLimit,
    leaderboard: paginated,
  };
}

export default LeaderboardModel;

