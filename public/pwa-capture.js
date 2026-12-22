// Cattura immediata del prompt di installazione PWA (file esterno per CSP senza unsafe-inline)
window.__pwaDeferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  window.__pwaDeferredPrompt = e;
  window.dispatchEvent(new Event('pwa-deferred-prompt-ready'));
});
window.addEventListener('appinstalled', function () {
  window.__pwaDeferredPrompt = null;
  window.dispatchEvent(new Event('pwa-app-installed'));
});
