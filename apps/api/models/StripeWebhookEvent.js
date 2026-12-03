import mongoose from 'mongoose';

/**
 * Persistent idempotency ledger for processed Stripe webhook event IDs.
 * Adapted from rx_savings_watch/server/src/routes/b2b.js (`stripe_webhook_events`),
 * recording an event ID strictly AFTER its handler completes so failed deliveries
 * return 500 and are retried by Stripe.
 */
const stripeWebhookEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

let StripeWebhookEvent;
try {
  StripeWebhookEvent = mongoose.model('StripeWebhookEvent');
} catch {
  StripeWebhookEvent = mongoose.model('StripeWebhookEvent', stripeWebhookEventSchema);
}

/**
 * Production MongoDB-backed idempotency store (no in-memory fallback in production code).
 */
export const mongoWebhookEventStore = {
  async hasProcessed(eventId) {
    if (!eventId) return false;
    const exists = await StripeWebhookEvent.exists({ eventId });
    return Boolean(exists);
  },

  async recordProcessed(eventId, eventType) {
    if (!eventId) return;
    try {
      await StripeWebhookEvent.create({
        eventId,
        eventType: String(eventType || 'unknown'),
      });
    } catch (err) {
      // Concurrent duplicate delivery raced after processing succeeded
      if (err && err.code === 11000) return;
      throw err;
    }
  },
};

export default StripeWebhookEvent;
