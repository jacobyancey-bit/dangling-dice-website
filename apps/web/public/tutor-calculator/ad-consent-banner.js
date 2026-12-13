// Wires up the #adConsent banner. Loaded at the end of <body>, after ad-consent.js.
(function () {
  var ads = window.adConsent;
  var el = function (id) { return document.getElementById(id); };
  var banner = el('adConsent');
  var choices = el('adChoices');
  choices.hidden = false;
  if (ads.gpc) {
    el('adConsentText').firstChild.data = 'Your browser sends Global Privacy Control, so Google Ads cookies are off on this page. ';
    el('adDecline').textContent = 'Close';
    el('adAccept').hidden = true;
  }
  function close() { banner.hidden = true; choices.focus({ preventScroll: true }); }
  choices.addEventListener('click', function () { banner.hidden = false; banner.focus(); });
  el('adAccept').addEventListener('click', function () { ads.set('granted'); ads.load(); close(); });
  el('adDecline').addEventListener('click', function () {
    ads.set('denied');
    ads.clear();
    // A running tag can't be unloaded, so start the page again without it
    if (ads.loaded) location.reload(); else close();
  });
  if (ads.gpc) ads.clear();
  else if (!ads.get()) banner.hidden = false;
})();
