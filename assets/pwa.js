// Registers the service worker and shows an "Install app" button where the browser allows it.
(() => {
  const base = document.currentScript.src.replace(/assets\/pwa\.js.*$/, '');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(base + 'sw.js', {scope: base}).catch(() => {});
  let prompt = null;
  const btns = () => document.querySelectorAll('[data-install]');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const show = on => btns().forEach(b => b.hidden = !on);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; show(true); });
  addEventListener('appinstalled', () => show(false));
  addEventListener('DOMContentLoaded', () => {
    if (!standalone && isIOS) show(true);
    btns().forEach(b => b.onclick = async () => {
      if (prompt) { prompt.prompt(); await prompt.userChoice; prompt = null; show(false); }
      else if (isIOS) alertBox('iPhone: tap the Share button ⬆️ in Safari, then "Add to Home Screen".');
    });
  });
  function alertBox(msg) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:20px;z-index:99;background:#211d40;color:#fff;border:1px solid #ff6b3d;border-radius:16px;padding:16px;font:15px Inter,sans-serif;box-shadow:0 20px 40px rgba(0,0,0,.5)';
    d.textContent = msg; d.onclick = () => d.remove(); document.body.append(d); setTimeout(() => d.remove(), 8000);
  }
})();
