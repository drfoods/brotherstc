/* BROTHERS TC | December Hall of Fame glow v2
   Display only. Does not access Firebase, attendance, or ranking data.
   Place <script src="./brotherstc_december_hof_glow_v2.js?v=2" defer></script>
   before </body> in index.html.
*/
(() => {
  'use strict';
  const STYLE_ID = 'btc-hof-glow-v2-css';
  const TEXT_CLASS = 'btc-hof-glow-v2';
  const ICON_CLASS = 'btc-hof-glow-v2-icon';
  const LABEL_RE = /명예\s*의\s*전당|hall\s*of\s*fame/i;
  const DECEMBER_RE = /12\s*월|2026[-./]12|december/i;
  const EXCLUDED = 'script,style,noscript,textarea,header,footer,aside,nav,.side-panel,.nav';

  const css = `
    @keyframes btcHofGlowV2 {
      0%, 28%, 100% { opacity: 1; text-shadow: 0 0 0 transparent; filter: brightness(1); }
      46% { opacity: .55; text-shadow: 0 0 12px rgba(189,255,73,.90), 0 0 22px rgba(189,255,73,.35); filter: brightness(1.36); }
      66% { opacity: 1; text-shadow: 0 0 7px rgba(189,255,73,.60); filter: brightness(1.17); }
    }
    @keyframes btcHofIconGlowV2 {
      0%, 26%, 100% { opacity: 1; filter: drop-shadow(0 0 0 transparent); }
      48% { opacity: .57; filter: drop-shadow(0 0 8px rgba(189,255,73,.95)); }
      67% { opacity: 1; filter: drop-shadow(0 0 4px rgba(189,255,73,.55)); }
    }
    .${TEXT_CLASS} { display: inline-block; animation: btcHofGlowV2 2.8s ease-in-out infinite !important; }
    .${ICON_CLASS} { display: inline-block; animation: btcHofIconGlowV2 2.8s ease-in-out infinite !important; }
    @media (prefers-reduced-motion: reduce) {
      .${TEXT_CLASS}, .${ICON_CLASS} { animation: none !important; }
    }
  `;

  const koreaDecember = () => {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(new Date()) === '12'; }
    catch (_) { return new Date().getMonth() === 11; }
  };

  function isDecemberArea(el) {
    const own = (el.textContent || '').trim();
    if (DECEMBER_RE.test(own)) return true;
    // During December, the active Hall of Fame is the one the user asked to highlight.
    if (koreaDecember()) return true;
    const box = el.closest('[class*="hall"],[class*="hof"],section,article,.panel,.card');
    return DECEMBER_RE.test((box?.textContent || '').slice(0,500));
  }

  function highlightHeading(el) {
    if (!el || el.classList.contains(TEXT_CLASS)) return;
    el.classList.add(TEXT_CLASS);
    // Animate a separate trophy/icon if the heading contains one.
    for (const child of el.querySelectorAll('span,i,svg,[class*="icon"]')) {
      if (/🏆|🥇|🏅|👑|⭐/.test(child.textContent || '') ||
          /trophy|medal|crown|award/i.test(String(child.getAttribute('class') || ''))) {
        child.classList.add(ICON_CLASS);
      }
    }
  }

  function scan() {
    const root = document.querySelector('#app') || document.querySelector('main') || document.body;
    if (!root) return;
    // Unlike v1, search actual text nodes instead of a narrow list of tag names.
    // This also catches headings inserted later by hall-of-fame.js / Firebase.
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const matches = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(EXCLUDED) || parent.closest('.' + TEXT_CLASS)) continue;
      const text = node.nodeValue || '';
      if (LABEL_RE.test(text) && text.trim().length <= 120) matches.push(node);
    }
    for (const textNode of matches) {
      const parent = textNode.parentElement;
      if (!parent || !isDecemberArea(parent)) continue;
      const heading = parent.closest('h1,h2,h3,h4,h5,h6,[class*="title"],[class*="heading"]');
      // Mark the actual short heading where possible, preserving DOM and event listeners.
      if (heading && heading.textContent.trim().length <= 120 && !heading.closest(EXCLUDED)) {
        highlightHeading(heading);
      } else if (parent.textContent.trim().length <= 120 && parent.childNodes.length <= 3 &&
                 !parent.matches('a,button') && !parent.closest('a,button')) {
        highlightHeading(parent);
      } else {
        // Complex card: wrap ONLY the label text, not the whole card.
        const mark = document.createElement('span');
        mark.className = TEXT_CLASS;
        mark.textContent = textNode.nodeValue;
        textNode.replaceWith(mark);
      }
    }
  }

  function init() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = css;
      document.head.appendChild(style);
    }
    let pending = false;
    const schedule = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; scan(); });
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
