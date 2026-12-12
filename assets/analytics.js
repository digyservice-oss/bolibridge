// Google Analytics 4 for BoliBridge.
// Replace G-XXXXXXXXXX with your GA4 Measurement ID (Google Analytics > Admin > Data streams > Web).
// This is the ONLY place the ID lives. While it is G-XXXXXXXXXX, nothing is loaded or tracked.
(function () {
  var GA_ID = 'G-XXXXXXXXXX';
  if (!/^G-[A-Z0-9]+$/.test(GA_ID) || GA_ID === 'G-XXXXXXXXXX') return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', GA_ID);
})();
