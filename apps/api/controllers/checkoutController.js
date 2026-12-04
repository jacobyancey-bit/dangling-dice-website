import Stripe from 'stripe';
import crypto from 'crypto';
import Item from '../models/Item.js';
import Order from '../models/Order.js';
import { LICENSE_TIERS } from '@dangling-dice/shared';
import {
  API_TIER_CONFIG,
  createApiKeyRecord,
  upgradeApiKeyTier,
  markSubscriptionPastDue,
  markSubscriptionRenewed,
  syncSubscriptionStatus,
  cancelSubscriptionApiKey,
} from '../models/ApiKey.js';
import { mongoWebhookEventStore } from '../models/StripeWebhookEvent.js';

const API_TIER_PRICE_ENV = {
  pro: 'STRIPE_PRICE_API_PRO',
  ultra: 'STRIPE_PRICE_API_ULTRA',
  enterprise: 'STRIPE_PRICE_API_ENTERPRISE',
};

export function getApiTierPriceId(tier) {
  const envName = API_TIER_PRICE_ENV[String(tier || '').toLowerCase()];
  if (!envName) return null;
  return (process.env[envName] || '').trim() || null;
}

function extractInvoiceSubscriptionId(invoice) {
  if (!invoice || typeof invoice !== 'object') return null;
  if (typeof invoice.subscription === 'string' && invoice.subscription.trim()) {
    return invoice.subscription.trim();
  }
  const parentSub = invoice.parent?.subscription_details?.subscription;
  if (typeof parentSub === 'string' && parentSub.trim()) {
    return parentSub.trim();
  }
  if (parentSub && typeof parentSub === 'object' && typeof parentSub.id === 'string' && parentSub.id.trim()) {
    return parentSub.id.trim();
  }
  return null;
}

// Lazy-initialize Stripe client
const getStripe = () => {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY is not configured in environment variables');
  }
  return new Stripe(secretKey);
};

/**
 * Resolves license tier details and pricing
 */
function resolveTierAndPrice(item, requestedTier = 'standard_lease') {
  const tierKey = Object.keys(LICENSE_TIERS).find(
    (key) => LICENSE_TIERS[key].id === requestedTier
  );

  const tier = tierKey ? LICENSE_TIERS[tierKey] : LICENSE_TIERS.STANDARD_LEASE;
  let priceUsd = tier.defaultPriceUsd;

  // If item has a custom base price and user selected standard/digital, honor item base price
  if (item.price && item.price > 0 && (tier.id === 'standard_lease' || tier.id === 'digital_asset')) {
    priceUsd = item.price;
  }

  return { tier, priceUsd };
}

/**
 * @desc    Create a Stripe Checkout Session for studio resources or beat licenses
 * @route   POST /api/checkout/create-session
 * @access  Public / Optional Auth
 */
export const createCheckoutSession = async (req, res, next) => {
  try {
    const { itemId, licenseTier = 'standard_lease', customerEmail, successUrl, cancelUrl } = req.body;

    if (!itemId) {
      return res.status(400).json({ success: false, message: 'Item ID is required for checkout' });
    }

    if (!customerEmail) {
      return res.status(400).json({ success: false, message: 'Customer email is required for checkout' });
    }

    const item = await Item.findById(itemId);
    if (!item || !item.isAvailable) {
      return res.status(404).json({ success: false, message: 'Requested studio resource is unavailable or not found' });
    }

    const { tier, priceUsd } = resolveTierAndPrice(item, licenseTier);
    const amountInCents = Math.round(priceUsd * 100);

    const stripe = getStripe();
    const clientBase = process.env.CLIENT_URL || 'http://localhost:3000';
    const redirectSuccess = successUrl || `${clientBase}/?payment=success&session_id={CHECKOUT_SESSION_ID}`;
    const redirectCancel = cancelUrl || `${clientBase}/?payment=cancelled`;

    const session = await stripe.checkout.sessions.create({
      // Stripe API 2026-09-30+ rejects `payment_method_types` on Checkout Sessions.
      allowed_payment_method_types: ['card'],
      mode: 'payment',
      allow_promotion_codes: true,
      customer_email: customerEmail,
      client_reference_id: req.user?._id?.toString() || undefined,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${item.title} — ${tier.name}`,
              description: tier.description,
              images: item.imageUrl && item.imageUrl.startsWith('http') ? [item.imageUrl] : undefined,
            },
            unit_amount: amountInCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        itemId: item._id.toString(),
        itemTitle: item.title,
        licenseTier: tier.id,
        customerEmail: customerEmail.toLowerCase(),
        userId: req.user?._id?.toString() || '',
      },
      success_url: redirectSuccess,
      cancel_url: redirectCancel,
    });

    // Record initial pending Order in MongoDB
    await Order.create({
      customerEmail: customerEmail.toLowerCase(),
      customerName: req.user?.name || 'Valued Creator',
      user: req.user?._id || null,
      item: item._id,
      itemTitle: item.title,
      licenseTier: tier.id,
      amount: priceUsd,
      currency: 'usd',
      stripeSessionId: session.id,
      status: 'pending',
    });

    res.status(200).json({
      success: true,
      data: {
        sessionId: session.id,
        checkoutUrl: session.url,
        amount: priceUsd,
        currency: 'usd',
        tier: tier.name,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a Stripe Checkout Session for Developer API Subscriptions
 * @route   POST /api/checkout/create-api-session
 * @access  Public
 */
export const createApiSubscriptionSessionHandler = ({ stripeFactory = getStripe } = {}) => async (req, res, next) => {
  try {
    const { customerEmail, tier = 'pro', apiKey, successUrl, cancelUrl } = req.body;

    if (!customerEmail) {
      return res.status(400).json({ success: false, message: 'Customer email is required for API checkout' });
    }

    const selectedTier = String(tier || 'pro').toLowerCase();
    const cfg = API_TIER_CONFIG[selectedTier];
    if (!cfg || cfg.priceUsd <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription tier selected. Choose "pro" ($9.99) or "ultra" ($29.99).',
      });
    }

    const priceId = getApiTierPriceId(selectedTier);
    if (!priceId) {
      return res.status(503).json({
        success: false,
        message: `Recurring Stripe price is not configured for tier "${selectedTier}" (${API_TIER_PRICE_ENV[selectedTier]}).`,
      });
    }

    let targetKey = typeof apiKey === 'string' && apiKey.trim() ? apiKey.trim() : null;
    if (!targetKey) {
      const newKeyDoc = await createApiKeyRecord({
        ownerEmail: customerEmail,
        name: `${cfg.name} Key`,
        tier: 'free',
      });
      targetKey = newKeyDoc.key;
    }

    const stripe = stripeFactory();
    const clientBase = process.env.DEV_URL || process.env.CLIENT_URL || 'https://dev.dangling-dice-studios.com';
    const redirectSuccess = successUrl || `${clientBase}/#billingSuccess?session_id={CHECKOUT_SESSION_ID}&key=${targetKey}`;
    const redirectCancel = cancelUrl || `${clientBase}/#billingCancelled`;

    const session = await stripe.checkout.sessions.create({
      // Stripe API 2026-09-30+ rejects `payment_method_types` on Checkout Sessions.
      allowed_payment_method_types: ['card'],
      mode: 'subscription',
      allow_promotion_codes: true,
      customer_email: customerEmail,
      client_reference_id: targetKey,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      metadata: {
        type: 'api_subscription',
        tier: selectedTier,
        apiKey: targetKey,
      },
      subscription_data: {
        metadata: {
          type: 'api_subscription',
          tier: selectedTier,
          apiKey: targetKey,
        },
      },
      success_url: redirectSuccess,
      cancel_url: redirectCancel,
    });

    res.status(200).json({
      success: true,
      data: {
        sessionId: session.id,
        checkoutUrl: session.url,
        amount: cfg.priceUsd,
        currency: 'usd',
        tier: cfg.name,
        apiKey: targetKey,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createApiSubscriptionSession = createApiSubscriptionSessionHandler();

/**
 * @desc    Handle Stripe Webhook events (Fulfills orders and manages API subscription lifecycle)
 *          Adapted from rx_savings_watch/server/src/routes/b2b.js with post-success event-ID idempotency.
 * @route   POST /api/checkout/webhook
 * @access  Public (Validated with Stripe HMAC Signature)
 */
export const createHandleWebhook = ({
  stripeFactory = getStripe,
  eventStore = mongoWebhookEventStore,
  keyOps = {
    upgradeApiKeyTier,
    markSubscriptionPastDue,
    markSubscriptionRenewed,
    syncSubscriptionStatus,
    cancelSubscriptionApiKey,
  },
} = {}) => async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;

  try {
    if (process.env.NODE_ENV === 'production' || webhookSecret) {
      const stripe = stripeFactory();
      if (!sig || !webhookSecret) {
        return res.status(400).send('Webhook Error: Missing Stripe signature or webhook secret configuration');
      }
      // Use raw body for cryptographic signature verification
      event = stripe.webhooks.constructEvent(req.rawBody || req.body, sig, webhookSecret);
    } else {
      // Local development / testing only without webhook secret
      event = req.body;
    }
  } catch (err) {
    console.error(`[Webhook Signature Error]: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const eventId = typeof event?.id === 'string' && event.id.trim() ? event.id.trim() : null;
  const eventType = event?.type || '';
  const obj = event?.data?.object || {};

  try {
    if (eventId && (await eventStore.hasProcessed(eventId))) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    if (eventType === 'checkout.session.completed') {
      // 1. API Subscription / Key Fulfillment (linked strictly by client_reference_id / metadata.apiKey, never email)
      if (obj.metadata?.type === 'api_subscription') {
        const apiKey = (obj.client_reference_id || obj.metadata?.apiKey || '').trim();
        const tier = String(obj.metadata?.tier || '').toLowerCase();
        if (apiKey && tier) {
          await keyOps.upgradeApiKeyTier({
            key: apiKey,
            tier,
            stripeCustomerId: typeof obj.customer === 'string' ? obj.customer : null,
            stripeSubscriptionId: typeof obj.subscription === 'string' ? obj.subscription : null,
            subscriptionStatus: obj.subscription ? 'active' : 'grandfathered',
          });
          console.log(`[Stripe API Fulfillment] API Key upgraded to tier "${tier}"`);
        }
      } else {
        // 2. Studio Resource / Beat License Fulfillment (one-time payment)
        const licenseKey = `DDS-LIC-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const order = await Order.findOneAndUpdate(
          { stripeSessionId: obj.id },
          {
            status: 'completed',
            stripePaymentIntentId: obj.payment_intent || null,
            licenseKey,
            downloadUrl: `/api/orders/download/${licenseKey}`,
            paidAt: new Date(),
          },
          { new: true }
        );

        if (order) {
          console.log(`[Stripe Fulfillment] Order fulfilled for ${order.customerEmail} (${order.licenseKey})`);
        }
      }
    } else if (eventType === 'invoice.payment_failed') {
      // Keep paid tier active during Stripe smart retries; mark past_due only for subscription-backed keys
      const subId = extractInvoiceSubscriptionId(obj);
      if (subId) {
        await keyOps.markSubscriptionPastDue(subId);
      }
    } else if (eventType === 'invoice.paid' || eventType === 'invoice.payment_succeeded') {
      const subId = extractInvoiceSubscriptionId(obj);
      if (subId) {
        await keyOps.markSubscriptionRenewed(subId);
      }
    } else if (eventType === 'customer.subscription.updated') {
      const subId = typeof obj.id === 'string' ? obj.id.trim() : '';
      const subStatus = typeof obj.status === 'string' ? obj.status : '';
      if (subId && subStatus) {
        await keyOps.syncSubscriptionStatus(subId, subStatus);
      }
    } else if (eventType === 'customer.subscription.deleted') {
      const subId = typeof obj.id === 'string' ? obj.id.trim() : '';
      if (subId) {
        await keyOps.cancelSubscriptionApiKey(subId);
      }
    }

    // Record event ID ONLY AFTER processing succeeds so transient failures trigger Stripe retries
    if (eventId) {
      await eventStore.recordProcessed(eventId, eventType);
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    console.error(`[Webhook Processing Error]: ${err.message}`);
    return res.status(500).json({ received: false, error: 'Webhook processing failed' });
  }
};

export const handleWebhook = createHandleWebhook();

/**
 * @desc    Get order fulfillment details by Stripe Session ID (Used on post-checkout page)
 * @route   GET /api/checkout/order/:sessionId
 * @access  Public
 */
export const getOrderBySessionId = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const order = await Order.findOne({ stripeSessionId: sessionId }).populate('item', 'title category mediaUrl imageUrl');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order session not found' });
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get customer purchase history & digital licenses
 * @route   GET /api/orders
 * @access  Private (or by email filter)
 */
export const getMyOrders = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authorized: Authentication required to view orders' });
    }

    const filter = {};

    if (req.user.role === 'admin') {
      if (req.query.email) {
        filter.customerEmail = req.query.email.toLowerCase();
      }
    } else {
      filter.$or = [{ user: req.user._id }, { customerEmail: req.user.email.toLowerCase() }];
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 }).populate('item', 'title category');

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};

// Stripe-hosted customer portal login page (public link; Stripe emails the customer a one-time code,
// so only the real owner of the email can get in). Override per environment with STRIPE_PORTAL_LOGIN_URL.
const DEFAULT_PORTAL_LOGIN_URL = 'https://billing.stripe.com/p/login/eVqfZj0MAgPa0ibezd5ZC00';
const STRIPE_PORTAL_LOGIN_PREFIX = 'https://billing.stripe.com/p/login/';
const SIMPLE_EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function getPortalLoginUrl(email) {
  const configured = (process.env.STRIPE_PORTAL_LOGIN_URL || '').trim();
  const base = configured.startsWith(STRIPE_PORTAL_LOGIN_PREFIX) ? configured : DEFAULT_PORTAL_LOGIN_URL;
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!cleanEmail || !SIMPLE_EMAIL.test(cleanEmail)) return base;
  const url = new URL(base);
  url.searchParams.set('prefilled_email', cleanEmail);
  return url.toString();
}

/**
 * @desc    Return the Stripe customer portal login link for self-service billing.
 *          Never creates a portal session server-side: ownership of the email is verified by Stripe
 *          via a one-time code, which closes the email/customerId -> billing-data IDOR.
 * @route   POST /api/checkout/portal (alias: /api/checkout/create-portal-session)
 * @access  Public
 */
export const createPortalSession = (req, res) => {
  const { email } = req.body || {};
  return res.status(200).json({
    success: true,
    url: getPortalLoginUrl(email),
    verification: 'stripe_email_one_time_code',
  });
};
