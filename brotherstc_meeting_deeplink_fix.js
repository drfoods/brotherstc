/* BROTHERS TC: open the existing Gatherings panel for #gatherings links.
   No changes to attendance, Firebase, Hall of Fame, or the Gatherings data. */
(() => {
  'use strict';
  const HASH = '#gatherings';
  const base = () => window.location.pathname + window.location.search;
  let observer = null;

  function openFromLink() {
    if (window.location.hash !== HASH) return;
    const menu = document.getElementById('gt-menu');
    const main = document.querySelector('.layout .main, main.main');
    if (!menu || !main) return;
    if (!main.classList.contains('gt-open')) menu.click();
    if (main.classList.contains('gt-open') && observer) {
      observer.disconnect();
      observer = null;
    }
  }

  // Keep the shareable address synchronized even with older gatherings.js versions.
  document.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('#gt-menu, [data-gt-home-gatherings]')) {
      if (window.location.hash !== HASH) {
        window.history.replaceState(null, '', base() + HASH);
      }
    } else if (target.closest('[data-page]') && window.location.hash === HASH) {
      window.history.replaceState(null, '', base());
    }
  }, true);

  function start() {
    const app = document.getElementById('app');
    if (!app || window.location.hash !== HASH) return;
    observer = new MutationObserver(openFromLink);
    observer.observe(app, { childList: true, subtree: true });
    openFromLink();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
