/* BROTHERS TC | December Hall of Fame title glow
   Add after the existing app.js in index.html.
   Display-only: no Firebase access, no attendance or ranking changes.
*/
(() => {
  'use strict';
  const STYLE_ID = 'btc-december-hof-glow-style';
  const TITLE_CLASS = 'btc-december-hof-glow';
  const ICON_CLASS = 'btc-december-hof-icon-glow';
  const titleRe = /명예\s*의\s*전당|hall\s*of\s*fame/i;
  const decemberRe = /12\s*월|2026[-./]12(?:\D|$)|december/i;
  const selectors = 'h1,h2,h3,h4,h5,h6,[class*="hof-title"],[class*="hall-title"],[class*="honor-title"],.panel-head strong,.card-title,button,span,strong,b';

  // Hide animation when visitors prefer reduced motion.
  const css = `
    @keyframes btc-hof-gentle-glow {
      0%, 100% { opacity: 1; text-shadow: 0 0 0 rgba(191, 255, 81, 0); }
      48% { opacity: .82; text-shadow: 0 0 8px rgba(191,255,81,.72), 0 0 17px rgba(191,255,81,.26); }
      64% { opacity: 1; text-shadow: 0 0 5px rgba(191,255,81,.32); }
    }
    @keyframes btc-hof-icon-twinkle {
      0%, 100% { opacity: 1; filter: drop-shadow(0 0 0 transparent); }
      50% { opacity: .76; filter: drop-shadow(0 0 5px rgba(191,255,81,.8)); }
    }
    .${TITLE_CLASS} {
      animation: btc-hof-gentle-glow 3.2s ease-in-out infinite !important;
      will-change: opacity, text-shadow;
    }
    .${ICON_CLASS} {
      animation: btc-hof-icon-twinkle 3.2s ease-in-out infinite !important;
    }
    @media (prefers-reduced-motion: reduce) {
      .${TITLE_CLASS}, .${ICON_CLASS} { animation: none !important; will-change: auto; }
    }
  `;

  function currentMonthIsDecember() {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' })
        .format(new Date()) === '12';
    } catch (_) {
      return new Date().getMonth() === 11;
    }
  }

  function tryMark() {
    if (!document.body) return;
    const candidates = Array.from(document.querySelectorAll(selectors));
    const selected = candidates.filter(el => {
      if (el.closest('nav,header,footer,aside,.side-panel,.nav')) return false;
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 85 || !titleRe.test(txt)) return false;
      // Prefer the smallest visible title, not every nested wrapper around the same title.
      const smaller = Array.from(el.querySelectorAll(selectors)).some(child =>
        child !== el && titleRe.test((child.textContent || '').trim()) &&
        (child.textContent || '').trim().length <= 85
      );
      if (smaller) return false;
      // Explicit December text always qualifies. Otherwise only pulse during December.
      // Prevent a visibly labeled previous month from receiving the effect.
      if (decemberRe.test(txt)) return true;
      const card = el.closest('section,article,.panel,.card,[class*="hof"],[class*="hall"]');
      const context = (card?.textContent || '').slice(0,350);
      return decemberRe.test(context) || (currentMonthIsDecember() && !/11\s*월|10\s*월|2026[-./]11/.test(context));
    });
    selected.forEach(el => {
      if (el.classList.contains(TITLE_CLASS)) return;
      el.classList.add(TITLE_CLASS);
      const icon = Array.from(el.querySelectorAll('span,i,svg,[class*="icon"]'))
        .find(child => /🏆|🥇|⭐|👑|🏅/.test(child.textContent || '') ||
          /trophy|medal|crown|award/.test(String(child.className?.baseVal || child.className || '').toLowerCase()));
      if (icon) icon.classList.add(ICON_CLASS);
    });
  }

  function init() {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = css;
      document.head.appendChild(st);
    }
    let queued = false;
    const rescan = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; tryMark(); });
    };
    rescan();
    // Some pages rebuild Hall of Fame after Firebase refresh or tab navigation.
    const obs = new MutationObserver(rescan);
    obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
