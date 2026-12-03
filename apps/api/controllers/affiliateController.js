/**
 * Partner & Affiliate Redirection Controller
 * 
 * Provides privacy-preserving outbound attribution redirects.
 * - Protects user PII by stripping all client-side query parameters and headers.
 * - Appends verified marketing UTM/subID tracking without exposing user identity.
 * - Enforces Referrer-Policy: strict-origin-when-cross-origin.
 */

const PARTNER_DIRECTORY = {
  atlas: {
    name: 'MongoDB Atlas Cloud',
    targetUrl: 'https://www.mongodb.com/cloud/atlas/register',
    envVar: 'AFFILIATE_ATLAS_URL',
    category: 'Cloud Hosting & Databases',
    description: 'Fully managed cloud document database with auto-scaling, global clusters, and vector search.',
    perkBadge: 'Free 512MB M0 Cluster',
    icon: '🍃',
    featured: true,
  },
  digitalocean: {
    name: 'DigitalOcean Droplets',
    targetUrl: 'https://www.digitalocean.com',
    envVar: 'AFFILIATE_DIGITALOCEAN_URL',
    category: 'Cloud Hosting & Databases',
    description: 'Simple, scalable cloud computing and virtual machines built for developers and startups.',
    perkBadge: '$200 Free 60-Day Credit',
    icon: '🌊',
    featured: true,
  },
  vpn: {
    name: 'Dangling Dice WireGuard VPN',
    targetUrl: 'https://vpn.dangling-dice-studios.com',
    category: 'Developer Tools',
    description: 'A WireGuard VPN app for Android, coming soon to Google Play.',
    perkBadge: 'Coming soon',
    icon: '🛡️',
    featured: true,
  },
  calculator: {
    name: 'Tutor Calculator on Google Play',
    targetUrl: 'https://play.google.com/store/apps/details?id=com.danglingdicestudios.aicalculator',
    category: 'Mobile Apps',
    description: 'Smart Android math solver with step-by-step explanations, graphing, and camera OCR scanning.',
    perkBadge: 'Official Google Play App',
    icon: '📱',
    featured: true,
  },
  rxsavings: {
    name: 'Rx Savings Watch on Google Play',
    targetUrl: 'https://play.google.com/store/apps/details?id=com.danglingdicestudios.rx',
    category: 'Mobile Apps',
    description: 'Android medication tracker with dose and refill reminders, plus live alerts when active generics become available.',
    perkBadge: 'Official Google Play App',
    icon: '💊',
    featured: true,
  },
  youtube: {
    name: 'Dangling Beats Official Channel',
    targetUrl: 'https://www.youtube.com/@danglingdicestudios',
    category: 'Official Channels',
    description: 'Original lofi, dark trap, and synthwave instrumentals crafted for code sessions and content creators.',
    perkBadge: '24/7 Focus Beats & Masterclasses',
    icon: '🎧',
    featured: true,
  },
  sweetwater: {
    name: 'Sweetwater Sound & Audio Gear',
    targetUrl: 'https://www.sweetwater.com',
    envVar: 'AFFILIATE_SWEETWATER_URL',
    category: 'Music Gear & Production',
    description: 'The premier online audio gear store for studio monitors, audio interfaces, microphones, and synthesizers.',
    perkBadge: 'Free Shipping & 2-Year Warranty',
    icon: '🎛️',
    featured: true,
  },
  amazon: {
    name: 'Amazon Pro Audio Gear',
    targetUrl: 'https://www.amazon.com/s?k=home+recording+studio+equipment',
    category: 'Music Gear & Production',
    description: 'Shop recording studio monitors, Focusrite audio interfaces, Shure microphones, and headphones on Amazon.',
    perkBadge: 'Amazon Associate Deals',
    icon: '📦',
    featured: true,
  },
  distrokid: {
    name: 'DistroKid Music Distribution',
    targetUrl: 'https://distrokid.com',
    envVar: 'AFFILIATE_DISTROKID_URL',
    category: 'Music Gear & Production',
    description: 'Get your beats and songs into Spotify, Apple Music, TikTok, and YouTube Music with unlimited uploads.',
    perkBadge: '7% Off Artist Discount',
    icon: '🚀',
    featured: true,
  },
  namecheap: {
    name: 'Namecheap Domains & SSL',
    targetUrl: 'https://www.namecheap.com',
    envVar: 'AFFILIATE_NAMECHEAP_URL',
    category: 'Cloud Hosting & Databases',
    description: 'Industry-leading domain registration, affordable SSL certificates, and fast DNS management.',
    perkBadge: 'Affordable .com & Free Privacy',
    icon: '🌐',
    featured: true,
  },
  rapidapi: {
    name: 'Dangling Dice API on RapidAPI',
    targetUrl: 'https://rapidapi.com/user/JacobYancey-zSna1bjQ-',
    category: 'Developer Tools',
    description: 'Developer REST APIs for schema inference, GIS acreage, PII redaction, finance math and music theory. Free tier available.',
    perkBadge: '100 Free Monthly Pulls',
    icon: '⚡',
    featured: true,
  },
  discord: {
    name: 'Dangling Dice Studios Discord',
    targetUrl: 'https://discord.gg/uFYMQahNZz',
    category: 'Official Channels',
    description: 'Official Discord community for music beatmakers, video creators, and developers.',
    perkBadge: 'Official Creator Community',
    icon: '💬',
    featured: true,
  },
  coffee: {
    name: 'Buy Me a Coffee (Studio Tip Jar)',
    targetUrl: 'https://buymeacoffee.com/danglingdicestudios',
    category: 'Creator Support',
    description: 'Support independent apps, beats and developer tools from Dangling Dice Studios.',
    perkBadge: 'Tip jar',
    icon: '☕',
    featured: true,
  },

  // --------------------------------------------------------------------------
  // Gaming Hub Hardware & Accessories Deals (games.dangling-dice-studios.com)
  // --------------------------------------------------------------------------
  'gear-truthear-red': {
    name: 'Truthear x Crinacle Zero:RED Dual Dynamic IEM',
    targetUrl: 'https://link.amazon/B06fKR4Id',
    category: 'Gaming Gear & Accessories',
    description: 'Dual dynamic driver in-ear monitors calibrated for competitive audio separation and footstep clarity.',
    perkBadge: 'Studio Footstep King',
    icon: '🎧',
    featured: true,
  },
  'gear-tangzu-waner': {
    name: 'Tangzu Wan’er S.G Studio Gaming IEM',
    targetUrl: 'https://link.amazon/B065eAwxi',
    category: 'Gaming Gear & Accessories',
    description: 'Sub-$25 budget-champion in-ear monitors with pinpoint spatial imaging for CS2, Valorant, and Apex.',
    perkBadge: 'Sub-$25 Budget Champion',
    icon: '🎧',
    featured: true,
  },
  'gear-vader-4-pro': {
    name: 'Flydigi Vader 4 Pro Controller (Hall Effect)',
    targetUrl: 'https://link.amazon/B02yw6zYq',
    category: 'Gaming Gear & Accessories',
    description: 'Hall-Effect anti-drift controller with adjustable thumbstick tension rings and 1000Hz polling rate.',
    perkBadge: 'Anti-Drift Hall Effect',
    icon: '🎮',
    featured: true,
  },
  'gear-dualsense-edge': {
    name: 'PlayStation DualSense Edge Wireless Controller',
    targetUrl: 'https://link.amazon/B034CXVo5',
    category: 'Gaming Gear & Accessories',
    description: 'Official Sony pro controller with swappable analog stick modules, trigger stop locks, and back paddles.',
    perkBadge: 'Official Pro Controller',
    icon: '🎮',
    featured: true,
  },
  'gear-kontrolfreek-galaxy': {
    name: 'KontrolFreek FPS Freek Galaxy Thumbstick Risers',
    targetUrl: 'https://link.amazon/B08fUcWSM',
    category: 'Gaming Gear & Accessories',
    description: 'Mixed-height thumbstick risers adding +120% range of motion for micro-adjustments in FPS shooters.',
    perkBadge: 'Precision Aim Mod',
    icon: '🕹️',
    featured: true,
  },
  'gear-rapid-trigger-kb': {
    name: 'Wooting 60HE+ / DrunkDeer Rapid-Trigger Keyboard',
    targetUrl: 'https://link.amazon/B02vEAd0w',
    category: 'Gaming Gear & Accessories',
    description: 'Magnetic Hall-Effect analog switches with 0.1mm rapid trigger for instant counter-strafing.',
    perkBadge: '0.1mm Rapid Trigger',
    icon: '⌨️',
    featured: true,
  },
  'gear-viper-v3-pro': {
    name: 'Razer Viper V3 Pro Ultra-Lightweight 8000Hz Mouse',
    targetUrl: 'https://link.amazon/B00okznev',
    category: 'Gaming Gear & Accessories',
    description: '54-gram ultra-lightweight esports mouse with genuine 8000Hz polling rate and optical Gen-3 switches.',
    perkBadge: '54g Pro Esports Mouse',
    icon: '🖱️',
    featured: true,
  },
  'gear-jbl-680nc': {
    name: 'JBL Tune 680NC Adaptive Noise Cancelling Headphones',
    targetUrl: 'https://link.amazon/B08Olf1eT',
    category: 'Audio Gear & Studio Monitors',
    description: 'Wireless adaptive active noise cancelling headphones with JBL Pure Bass sound, dual beamforming mics, and up to 70 hours of battery life.',
    perkBadge: 'Adaptive ANC & 70H Battery',
    icon: '🎧',
    featured: true,
  },
  'gear-jbl-tune-680nc': {
    name: 'JBL Tune 680NC Adaptive Noise Cancelling Headphones',
    targetUrl: 'https://link.amazon/B08Olf1eT',
    category: 'Audio Gear & Studio Monitors',
    description: 'Wireless adaptive active noise cancelling headphones with JBL Pure Bass sound, dual beamforming mics, and up to 70 hours of battery life.',
    perkBadge: 'Adaptive ANC & 70H Battery',
    icon: '🎧',
    featured: true,
  },
  'jbl-680nc': {
    name: 'JBL Tune 680NC Adaptive Noise Cancelling Headphones',
    targetUrl: 'https://link.amazon/B08Olf1eT',
    category: 'Audio Gear & Studio Monitors',
    description: 'Wireless adaptive active noise cancelling headphones with JBL Pure Bass sound, dual beamforming mics, and up to 70 hours of battery life.',
    perkBadge: 'Adaptive ANC & 70H Battery',
    icon: '🎧',
    featured: true,
  },
};

function resolvePartnerTargetUrl(slug, partner) {
  if (!partner.envVar) {
    return partner.targetUrl;
  }

  const configured = (process.env[partner.envVar] || '').trim();
  if (!configured) {
    console.warn(
      `[Affiliate Redirect] ${partner.envVar} is not set for /go/${slug}; falling back to bare URL ${partner.targetUrl}`
    );
    return partner.targetUrl;
  }

  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== 'https:') {
      console.warn(
        `[Affiliate Redirect] ${partner.envVar} for /go/${slug} must use https://; falling back to bare URL ${partner.targetUrl}`
      );
      return partner.targetUrl;
    }
    return parsed.toString();
  } catch {
    console.warn(
      `[Affiliate Redirect] ${partner.envVar} for /go/${slug} is not a valid URL; falling back to bare URL ${partner.targetUrl}`
    );
    return partner.targetUrl;
  }
}

/**
 * @desc    Redirect to verified partner URL with clean, anonymous subID attribution
 * @route   GET /go/:slug
 * @access  Public
 */
export const redirectPartner = (req, res) => {
  const { slug } = req.params;
  const normalizedSlug = slug?.toLowerCase();
  const partner = PARTNER_DIRECTORY[normalizedSlug];

  if (!partner) {
    return res.status(404).json({
      success: false,
      message: `Partner destination '${slug}' not recognized or no longer active`,
    });
  }

  // Sanitize source identifier (alpha-numeric only, max 30 chars, NO PII)
  const rawSource = req.query.src || req.query.source || 'hub';
  const cleanSource = String(rawSource).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);

  // Resolve configured affiliate URL from env, falling back to the bare partner URL with a warning
  const resolvedUrl = resolvePartnerTargetUrl(normalizedSlug, partner);

  // Construct target URL with clean campaign parameters (preserving any partner-supplied utm_* values)
  const target = new URL(resolvedUrl);
  if (!target.searchParams.has('utm_source')) {
    target.searchParams.set('utm_source', 'danglingdice');
  }
  if (!target.searchParams.has('utm_medium')) {
    target.searchParams.set('utm_medium', 'affiliate');
  }
  if (!target.searchParams.has('utm_campaign')) {
    target.searchParams.set('utm_campaign', cleanSource);
  }

  // Attach Amazon Associate Tracking Tag (Default: danglingdices-20)
  const amazonTag = process.env.AMAZON_ASSOCIATE_TAG || process.env.AMAZON_AFFILIATE_TAG || 'danglingdices-20';
  if ((target.hostname.includes('amazon.') || target.hostname.includes('amzn.to')) && amazonTag && !target.searchParams.has('tag')) {
    target.searchParams.set('tag', amazonTag);
  }

  // Set privacy and security headers
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  // Handle Amazon AppLink domains (link.amazon) that reject extra URL query params
  if (target.hostname.includes('link.amazon')) {
    console.log(`[Affiliate Redirect] partner=${slug} src=${cleanSource} (direct link.amazon)`);
    return res.redirect(302, resolvedUrl);
  }

  // Anonymous metric logging (zero personal information recorded)
  console.log(`[Affiliate Redirect] partner=${slug} src=${cleanSource} time=${new Date().toISOString()}`);

  return res.redirect(302, target.toString());
};

/**
 * @desc    Get public directory of verified partners & active deals
 * @route   GET /api/affiliates
 * @access  Public
 */
export const getPartnerDirectory = (req, res) => {
  const directory = Object.entries(PARTNER_DIRECTORY).map(([slug, data]) => ({
    slug,
    name: data.name,
    category: data.category,
    description: data.description,
    perkBadge: data.perkBadge,
    icon: data.icon,
    featured: data.featured,
    redirectUrl: `/go/${slug}`,
  }));

  res.status(200).json({
    success: true,
    count: directory.length,
    data: directory,
  });
};

