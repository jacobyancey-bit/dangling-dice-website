// Enforces the API plans on every /v1 endpoint.
//
//   With an API key:     the key's plan sets the per-minute limit (60, 300, 1,200 or 3,000) and the
//                        monthly quota (100, 5,000, 25,000 or 1,000,000), and every request counts.
//   Without a key:       the shared per-IP limit (300 requests per 15 minutes), as before.
//   Through RapidAPI:    RapidAPI enforces its own plans, so requests that carry the RapidAPI proxy
//                        secret skip these limits. (They all come from RapidAPI's addresses, so a per-IP
//                        limit would make every RapidAPI customer share one budget.)
//
// A key that is invalid or revoked gets 401 instead of being treated as anonymous, so a paid client
// with a broken key finds out rather than quietly falling back to the anonymous limit.
//
// Per-minute counts are kept in this server's memory, like the per-IP limit. With more than one API
// instance each would count separately; move both to a shared store (e.g. Redis) before scaling out.

import rateLimit from 'express-rate-limit';
import { apiLimiter } from './rateLimiter.js';
import { extractApiKey, hasValidRapidApiProxySecret } from './apiKeyMiddleware.js';
import { findApiKeyRecord, incrementApiKeyUsage, requestsThisPeriod, nextUsagePeriodStart } from '../models/ApiKey.js';

export const keyRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: (req) => req.apiKey.rateLimitPerMin,
  keyGenerator: (req) => `key:${req.apiKey.key}`,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  handler: (req, res, next, options) => {
    res.status(options.statusCode).json({
      success: false,
      error: 'RateLimited',
      message: `Your ${req.apiKey.tier} plan allows ${req.apiKey.rateLimitPerMin} requests per minute. Try again shortly.`,
      tier: req.apiKey.tier,
      rateLimitPerMin: req.apiKey.rateLimitPerMin,
    });
  },
});

export async function planLimits(req, res, next) {
  if (hasValidRapidApiProxySecret(req)) {
    req.apiKey = { key: null, tier: 'RAPIDAPI', monthlyQuota: null, requestsThisMonth: null, resolvedByPlanLimits: true };
    return next();
  }

  const rawKey = extractApiKey(req);
  if (!rawKey) return apiLimiter(req, res, next);

  let record;
  try {
    record = await findApiKeyRecord(rawKey);
  } catch (err) {
    return next(err);
  }
  if (!record || !record.isActive) {
    return res.status(401).json({
      success: false,
      error: 'InvalidApiKey',
      message: 'The API key is invalid or revoked. Remove it to use the free anonymous limit, or create a new key.',
      docs: 'https://dev.dangling-dice-studios.com',
    });
  }

  const used = requestsThisPeriod(record);
  const resetAt = nextUsagePeriodStart();
  res.setHeader('X-Quota-Limit', String(record.monthlyQuota));
  res.setHeader('X-Quota-Reset', resetAt.toISOString());
  if (used >= record.monthlyQuota) {
    res.setHeader('X-Quota-Remaining', '0');
    return res.status(429).json({
      success: false,
      error: 'QuotaExceeded',
      message: `This key has used its ${record.monthlyQuota.toLocaleString('en-US')} requests for this month (${record.tier} plan). The count resets on ${resetAt.toISOString().slice(0, 10)} (UTC).`,
      tier: record.tier,
      monthlyQuota: record.monthlyQuota,
      resetsAt: resetAt.toISOString(),
    });
  }

  req.apiKey = {
    key: record.key,
    ownerEmail: record.ownerEmail,
    tier: record.tier,
    monthlyQuota: record.monthlyQuota,
    rateLimitPerMin: record.rateLimitPerMin,
    requestsThisMonth: used + 1,
    resolvedByPlanLimits: true,
  };

  // Only requests the per-minute limit lets through count against the monthly quota
  return keyRateLimiter(req, res, (err) => {
    if (err) return next(err);
    res.setHeader('X-Quota-Remaining', String(Math.max(0, record.monthlyQuota - used - 1)));
    incrementApiKeyUsage(rawKey).catch(() => {});
    return next();
  });
}
