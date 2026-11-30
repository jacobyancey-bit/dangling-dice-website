// Games "worked / didn't work" feedback (trust plan, Phase 4).
//
//   POST /api/games/feedback          one report; Turnstile-protected and limited per IP
//   GET  /api/games/feedback/summary  public tallies per game and profile (notes are never returned)

import express from 'express';
import rateLimit from 'express-rate-limit';
import { requireTurnstile } from '../middleware/turnstile.js';
import {
  addGameFeedback,
  getGameFeedbackSummary,
  FEEDBACK_PROFILES,
  FEEDBACK_PLATFORMS,
  FEEDBACK_LIMITS,
} from '../models/GameFeedback.js';
import { GAMES_CATALOG } from '../../games/src/gameData.js';

const GAME_IDS = new Set(GAMES_CATALOG.map((g) => g.id));

// Enough for someone to report on several profiles, low enough that one IP can't swing a tally.
export const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many reports from this address. Please try again in an hour.' },
});

// Trim, collapse whitespace and strip control characters; empty becomes null.
function cleanText(value, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const s = value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? undefined : s;
}

export function validateFeedback(body = {}) {
  const errors = [];
  const { gameId, profile, worked, platform } = body;

  if (typeof gameId !== 'string' || !GAME_IDS.has(gameId)) errors.push('gameId must be one of the games on the site');
  if (!FEEDBACK_PROFILES.includes(profile)) errors.push(`profile must be one of: ${FEEDBACK_PROFILES.join(', ')}`);
  if (typeof worked !== 'boolean') errors.push('worked must be true or false');
  if (platform !== undefined && platform !== null && platform !== '' && !FEEDBACK_PLATFORMS.includes(platform)) {
    errors.push(`platform must be one of: ${FEEDBACK_PLATFORMS.join(', ')}`);
  }
  const headphones = cleanText(body.headphones, FEEDBACK_LIMITS.headphones);
  if (headphones === undefined) errors.push(`headphones must be text of at most ${FEEDBACK_LIMITS.headphones} characters`);
  const note = cleanText(body.note, FEEDBACK_LIMITS.note);
  if (note === undefined) errors.push(`note must be text of at most ${FEEDBACK_LIMITS.note} characters`);

  if (errors.length) return { errors };
  return { value: { gameId, profile, worked, platform: platform || null, headphones, note } };
}

export async function submitGameFeedback(req, res, next) {
  try {
    const { value, errors } = validateFeedback(req.body);
    if (errors) return res.status(400).json({ success: false, message: 'Invalid feedback.', errors });
    await addGameFeedback(value);
    const summary = await getGameFeedbackSummary();
    return res.status(201).json({ success: true, tally: summary[value.gameId]?.[value.profile] ?? { worked: 0, didNotWork: 0 } });
  } catch (err) {
    return next(err);
  }
}

export async function getFeedbackSummary(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.json({ success: true, summary: await getGameFeedbackSummary() });
  } catch (err) {
    return next(err);
  }
}

const router = express.Router();
router.get('/summary', getFeedbackSummary);
router.post('/', feedbackLimiter, requireTurnstile, submitGameFeedback);

export default router;
