import mongoose from 'mongoose';
import crypto from 'crypto';

// In-memory fallback map for offline / test environments
const memoryKeyStore = new Map();

const apiKeySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    ownerEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    name: {
      type: String,
      default: 'Default API Key',
      trim: true,
    },
    tier: {
      type: String,
      enum: ['free', 'pro', 'ultra', 'enterprise'],
      default: 'free',
    },
    monthlyQuota: {
      type: Number,
      default: 100,
    },
    requestsThisMonth: {
      type: Number,
      default: 0,
    },
    // The UTC month ("2026-11") that requestsThisMonth counts. A count from an earlier month is 0.
    usagePeriod: {
      type: String,
      default: null,
    },
    totalRequests: {
      type: Number,
      default: 0,
    },
    rateLimitPerMin: {
      type: Number,
      default: 60,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    stripeCustomerId: {
      type: String,
      default: null,
      index: true,
    },
    stripeSubscriptionId: {
      type: String,
      default: null,
      index: true,
    },
    subscribedTier: {
      type: String,
      enum: ['pro', 'ultra', 'enterprise', null],
      default: null,
    },
    subscriptionStatus: {
      type: String,
      enum: ['none', 'active', 'past_due', 'unpaid', 'canceled', 'grandfathered'],
      default: 'none',
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

let ApiKeyModel;
try {
  ApiKeyModel = mongoose.model('ApiKey');
} catch {
  ApiKeyModel = mongoose.model('ApiKey', apiKeySchema);
}

/**
 * Generate a cryptographically secure random API key prefixed with 'dds_live_'
 */
export function generateKeyString(prefix = 'dds_live_') {
  return `${prefix}${crypto.randomBytes(24).toString('hex')}`;
}

/** The current usage period: the UTC calendar month, e.g. "2026-11". */
export function currentUsagePeriod(now = new Date()) {
  return now.toISOString().slice(0, 7);
}

/** Start of the next usage period (when monthly quotas reset), as a Date. */
export function nextUsagePeriodStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** Requests a key has made this month. A count left over from an earlier month counts as 0. */
export function requestsThisPeriod(record, now = new Date()) {
  if (!record) return 0;
  return record.usagePeriod === currentUsagePeriod(now) ? record.requestsThisMonth || 0 : 0;
}

/**
 * Store a new API key record with MongoDB or in-memory fallback
 */
export const API_TIER_CONFIG = {
  free: {
    name: 'Free Basic Plan',
    priceUsd: 0,
    monthlyQuota: 100,
    rateLimitPerMin: 60,
    desc: 'Hobbyists and sandbox integration testing.',
  },
  pro: {
    name: 'Pro Developer Plan',
    priceUsd: 9.99,
    monthlyQuota: 5000,
    rateLimitPerMin: 300,
    desc: 'Discord bots, commercial web utilities, and active apps.',
  },
  ultra: {
    name: 'Commercial Ultra Plan',
    priceUsd: 29.99,
    monthlyQuota: 25000,
    rateLimitPerMin: 1200,
    desc: 'High-volume production SaaS, media conversion pipelines, and scale.',
  },
  enterprise: {
    name: 'Enterprise Scale Plan',
    priceUsd: 99.99,
    monthlyQuota: 1000000,
    rateLimitPerMin: 3000,
    desc: 'Dedicated enterprise infrastructure & uncapped throughput.',
  },
};

/**
 * Store a new API key record with MongoDB or in-memory fallback
 */
export async function createApiKeyRecord({ ownerEmail, name = 'Production App', tier = 'free' }) {
  const selectedTier = API_TIER_CONFIG[tier] ? tier : 'free';
  const cfg = API_TIER_CONFIG[selectedTier];

  const key = generateKeyString();

  const keyDoc = {
    key,
    ownerEmail: ownerEmail.toLowerCase().trim(),
    name: name.trim(),
    tier: selectedTier,
    monthlyQuota: cfg.monthlyQuota,
    requestsThisMonth: 0,
    usagePeriod: currentUsagePeriod(),
    totalRequests: 0,
    rateLimitPerMin: cfg.rateLimitPerMin,
    isActive: true,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    subscribedTier: null,
    subscriptionStatus: 'none',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  memoryKeyStore.set(key, { ...keyDoc });

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const created = await ApiKeyModel.create(keyDoc);
      return created.toObject();
    } catch {
      // fallback to memory record
    }
  }

  return keyDoc;
}

/**
 * Find and validate an API key record
 */
export async function findApiKeyRecord(key) {
  if (!key || typeof key !== 'string') return null;

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const found = await ApiKeyModel.findOne({ key, isActive: true });
      if (found) return found;
    } catch {
      // fallback to memory
    }
  }

  const mem = memoryKeyStore.get(key);
  if (mem && mem.isActive) {
    return mem;
  }
  return null;
}

/**
 * Record API key usage increment
 */
export async function incrementApiKeyUsage(key) {
  if (!key) return;

  const now = new Date();
  const period = currentUsagePeriod(now);

  const mem = memoryKeyStore.get(key);
  if (mem) {
    if (mem.usagePeriod !== period) {
      mem.usagePeriod = period;
      mem.requestsThisMonth = 0;
    }
    mem.requestsThisMonth += 1;
    mem.totalRequests += 1;
    mem.lastUsedAt = now;
  }

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      // Same month: add one. First request of a new month: start the count again at 1.
      const same = await ApiKeyModel.updateOne(
        { key, usagePeriod: period },
        { $inc: { requestsThisMonth: 1, totalRequests: 1 }, $set: { lastUsedAt: now } }
      );
      if (same.matchedCount === 0) {
        await ApiKeyModel.updateOne(
          { key, usagePeriod: { $ne: period } },
          { $set: { usagePeriod: period, requestsThisMonth: 1, lastUsedAt: now }, $inc: { totalRequests: 1 } }
        );
      }
    } catch {
      // silent
    }
  }
}

/**
 * Deactivate / revoke an API key
 */
export async function revokeApiKeyRecord(key) {
  const mem = memoryKeyStore.get(key);
  if (mem) {
    mem.isActive = false;
  }

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const res = await ApiKeyModel.findOneAndUpdate(
        { key },
        { isActive: false },
        { new: true }
      );
      return !!res;
    } catch {
      // fallback
    }
  }

  return !!mem;
}

/**
 * Upgrade an API key tier and quota upon confirmed Stripe payment.
 * Links the key to a Stripe subscription ID when present (leaving existing one-time
 * keys with stripeSubscriptionId = null untouched by subscription lifecycle webhooks).
 */
export async function upgradeApiKeyTier({
  key,
  tier,
  stripeCustomerId = null,
  stripeSubscriptionId = null,
  subscriptionStatus = null,
}) {
  if (!key || !API_TIER_CONFIG[tier]) return null;
  const cfg = API_TIER_CONFIG[tier];
  const resolvedStatus =
    subscriptionStatus || (stripeSubscriptionId ? 'active' : 'grandfathered');
  const resolvedSubscribedTier = tier === 'free' ? null : tier;

  const updateFields = {
    tier,
    monthlyQuota: cfg.monthlyQuota,
    rateLimitPerMin: cfg.rateLimitPerMin,
    isActive: true,
    subscriptionStatus: resolvedStatus,
  };
  if (resolvedSubscribedTier) {
    updateFields.subscribedTier = resolvedSubscribedTier;
  }
  if (stripeCustomerId) {
    updateFields.stripeCustomerId = String(stripeCustomerId);
  }
  if (stripeSubscriptionId) {
    updateFields.stripeSubscriptionId = String(stripeSubscriptionId);
  }

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    const updated = await ApiKeyModel.findOneAndUpdate(
      { key },
      updateFields,
      { new: true }
    );
    if (updated) {
      const obj = updated.toObject();
      if (memoryKeyStore.has(key)) {
        memoryKeyStore.set(key, { ...memoryKeyStore.get(key), ...updateFields, updatedAt: new Date() });
      }
      return obj;
    }
    return null;
  }

  const mem = memoryKeyStore.get(key);
  if (mem) {
    Object.assign(mem, updateFields, { updatedAt: new Date() });
    return mem;
  }
  return null;
}

function findMemoryRecordBySubscriptionId(subId) {
  for (const record of memoryKeyStore.values()) {
    if (record.stripeSubscriptionId && record.stripeSubscriptionId === subId) {
      return record;
    }
  }
  return null;
}

/**
 * Mark a subscription-backed API key as past_due while Stripe retries run.
 * Intentionally keeps the paid tier and quota active until Stripe moves the
 * subscription to unpaid or canceled. Never matches grandfathered keys (null sub ID).
 */
export async function markSubscriptionPastDue(stripeSubscriptionId) {
  const subId = typeof stripeSubscriptionId === 'string' ? stripeSubscriptionId.trim() : '';
  if (!subId) return null;

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    const updated = await ApiKeyModel.findOneAndUpdate(
      { stripeSubscriptionId: subId, subscriptionStatus: { $ne: 'canceled' } },
      { subscriptionStatus: 'past_due' },
      { new: true }
    );
    return updated ? updated.toObject() : null;
  }

  const mem = findMemoryRecordBySubscriptionId(subId);
  if (!mem || mem.subscriptionStatus === 'canceled') return null;
  mem.subscriptionStatus = 'past_due';
  mem.updatedAt = new Date();
  return mem;
}

/**
 * Sync an API key with Stripe's subscription status (`active`, `trialing`, `past_due`, `unpaid`, `canceled`).
 * Only downgrades to `free` on `unpaid` or `canceled`; restores `subscribedTier` when returning to `active`.
 * Never touches grandfathered keys (which have stripeSubscriptionId === null).
 */
export async function syncSubscriptionStatus(stripeSubscriptionId, stripeStatus) {
  const subId = typeof stripeSubscriptionId === 'string' ? stripeSubscriptionId.trim() : '';
  if (!subId) return null;
  const status = String(stripeStatus || '').trim().toLowerCase();
  if (!status) return null;

  const computePatch = (existing) => {
    if (!existing) return null;
    if (status === 'unpaid' || status === 'canceled') {
      const freeCfg = API_TIER_CONFIG.free;
      return {
        tier: 'free',
        monthlyQuota: freeCfg.monthlyQuota,
        rateLimitPerMin: freeCfg.rateLimitPerMin,
        subscriptionStatus: status,
      };
    }
    if (status === 'past_due') {
      if (existing.subscriptionStatus === 'canceled') return null;
      return {
        subscriptionStatus: 'past_due',
      };
    }
    if (status === 'active' || status === 'trialing') {
      const targetTier =
        existing.subscribedTier && API_TIER_CONFIG[existing.subscribedTier]
          ? existing.subscribedTier
          : existing.tier;
      const cfg = API_TIER_CONFIG[targetTier] || API_TIER_CONFIG.free;
      return {
        tier: targetTier,
        monthlyQuota: cfg.monthlyQuota,
        rateLimitPerMin: cfg.rateLimitPerMin,
        subscriptionStatus: 'active',
      };
    }
    return null;
  };

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    const existing = await ApiKeyModel.findOne({ stripeSubscriptionId: subId });
    const patch = computePatch(existing);
    if (!patch) return existing ? existing.toObject() : null;
    const updated = await ApiKeyModel.findOneAndUpdate(
      { _id: existing._id },
      patch,
      { new: true }
    );
    return updated ? updated.toObject() : null;
  }

  const mem = findMemoryRecordBySubscriptionId(subId);
  const patch = computePatch(mem);
  if (!patch) return mem || null;
  Object.assign(mem, patch, { updatedAt: new Date() });
  return mem;
}

/**
 * Restore an active paid subscription on invoice.paid / invoice.payment_succeeded,
 * without overriding a canceled subscription (guards against out-of-order delivery).
 */
export async function markSubscriptionRenewed(stripeSubscriptionId) {
  const subId = typeof stripeSubscriptionId === 'string' ? stripeSubscriptionId.trim() : '';
  if (!subId) return null;

  if (mongoose.connection && mongoose.connection.readyState === 1) {
    const existing = await ApiKeyModel.findOne({
      stripeSubscriptionId: subId,
      subscriptionStatus: { $ne: 'canceled' },
    });
    if (!existing) return null;
    const targetTier =
      existing.subscribedTier && API_TIER_CONFIG[existing.subscribedTier]
        ? existing.subscribedTier
        : existing.tier;
    const cfg = API_TIER_CONFIG[targetTier] || API_TIER_CONFIG.free;
    const updated = await ApiKeyModel.findOneAndUpdate(
      { _id: existing._id },
      {
        tier: targetTier,
        monthlyQuota: cfg.monthlyQuota,
        rateLimitPerMin: cfg.rateLimitPerMin,
        subscriptionStatus: 'active',
      },
      { new: true }
    );
    return updated ? updated.toObject() : null;
  }

  const mem = findMemoryRecordBySubscriptionId(subId);
  if (!mem || mem.subscriptionStatus === 'canceled') return null;
  const targetTier =
    mem.subscribedTier && API_TIER_CONFIG[mem.subscribedTier] ? mem.subscribedTier : mem.tier;
  const cfg = API_TIER_CONFIG[targetTier] || API_TIER_CONFIG.free;
  mem.tier = targetTier;
  mem.monthlyQuota = cfg.monthlyQuota;
  mem.rateLimitPerMin = cfg.rateLimitPerMin;
  mem.subscriptionStatus = 'active';
  mem.updatedAt = new Date();
  return mem;
}

/**
 * Downgrade a subscription-backed API key to `free` and mark `canceled` upon subscription deletion.
 * Never touches grandfathered keys (stripeSubscriptionId === null).
 */
export async function cancelSubscriptionApiKey(stripeSubscriptionId) {
  return syncSubscriptionStatus(stripeSubscriptionId, 'canceled');
}

export default ApiKeyModel;

