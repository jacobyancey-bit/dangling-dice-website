/**
 * Cloudflare Web Analytics (cookieless, no personal data) for every site.
 *
 * The beacon is added to built HTML only when CF_BEACON_TOKEN is set at build time
 * (Cloudflare dashboard → Analytics & Logs → Web Analytics → your site → JS snippet token).
 * Without the token nothing is injected, so local and preview builds send no analytics.
 * The API's Content-Security-Policy already allows static.cloudflareinsights.com and
 * cloudflareinsights.com for this beacon. No ad pixels are ever added here.
 */
export function cloudflareAnalytics(token = process.env.CF_BEACON_TOKEN) {
  return {
    name: 'dds-cloudflare-web-analytics',
    apply: 'build',
    transformIndexHtml(html) {
      if (!token) return html;
      const safe = String(token).replace(/[^a-zA-Z0-9]/g, '');
      return html.replace(
        '</body>',
        `  <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${safe}"}'></script>\n</body>`
      );
    },
  };
}
