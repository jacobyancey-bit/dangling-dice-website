// Google tag consent setup (GTM-T835ZDXF, Google Ads). Must load before the banner script.
// Nothing is requested from Google until the visitor accepts in the #adConsent banner,
// and never when the browser sends Global Privacy Control. Described in /privacy.
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.adConsent = {
  KEY: 'dds-ad-consent',
  gpc: navigator.globalPrivacyControl === true,
  loaded: false,
  get: function () { try { return localStorage.getItem(this.KEY); } catch (e) { return null; } },
  set: function (v) { try { localStorage.setItem(this.KEY, v); } catch (e) {} },
  load: function () {
    if (this.loaded || this.gpc) return;
    this.loaded = true;
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
    gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    gtag('js', new Date());
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-T835ZDXF';
    document.head.appendChild(s);
  },
  // Removes the Google Ads cookies and storage left by an earlier "Accept"
  clear: function () {
    var parts = location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_(gcl|gac)/.test(name)) return;
      domains.forEach(function (d) { document.cookie = name + '=; Max-Age=0; path=/' + d; });
    });
    try {
      Object.keys(localStorage).forEach(function (k) { if (/^_gcl/.test(k)) localStorage.removeItem(k); });
    } catch (e) {}
  }
};
if (window.adConsent.get() === 'granted') window.adConsent.load();
