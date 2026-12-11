/* BROTHERS TC | December Hall of Fame glow v3
   Visual effect only: title AND trophy/medal icon blink.
   Does not read/write Firebase, attendance, or rankings.
   Replace previous glow script tag with:
   <script src="./brotherstc_december_hof_glow_v3.js?v=3" defer></script>
*/
(() => {
  'use strict';

  const CSS_ID = 'brothers-hof-v3-style';
  const TEXT = 'brothers-hof-v3-title';
  const ICON = 'brothers-hof-v3-icon';
  const TITLE_RE = /명예\s*의\s*전당|hall\s*of\s*fame/i;
  const DECEMBER_RE = /12\s*월|2026[-./]12|december/i;
  const EMOJI_RE = /(🏆|🥇|🏅|👑|⭐|🌟|✨|🎖️?)/gu;
  const ALONE_ICON_RE = /^(?:\s|🏆|🥇|🏅|👑|⭐|🌟|✨|🎖|️)+$/u;
  const EXCLUDE = 'script,style,noscript,textarea,header,footer,aside,nav,.side-panel,.nav';

  const css = `
    @keyframes brothersHofTitleBlinkV3 {
      0%, 26%, 100% { opacity: 1; text-shadow: none; filter: brightness(1); }
      43% { opacity: .52; text-shadow: 0 0 12px rgba(191,255,79,.85); filter: brightness(1.25); }
      64% { opacity: 1; text-shadow: 0 0 6px rgba(191,255,79,.40); filter: brightness(1.08); }
    }
    @keyframes brothersHofIconBlinkV3 {
      0%, 32%, 53%, 66%, 100% {
        opacity: 1;
        filter: drop-shadow(0 0 3px rgba(191,255,79,.50));
        transform: scale(1);
      }
      40%, 59% {
        opacity: .20;
        filter: drop-shadow(0 0 12px rgba(191,255,79,1));
        transform: scale(1.10);
      }
      47% {
        opacity: 1;
        filter: drop-shadow(0 0 13px rgba(191,255,79,.95));
        transform: scale(1.09);
      }
    }
    .${TEXT} {
      animation: brothersHofTitleBlinkV3 3.1s ease-in-out infinite !important;
    }
    .${ICON} {
      display: inline-block;
      transform-origin: 50% 50%;
      animation: brothersHofIconBlinkV3 3.1s ease-in-out infinite !important;
      will-change: opacity, filter;
    }
    @media (prefers-reduced-motion: reduce) {
      .${TEXT}, .${ICON} { animation: none !important; }
    }
  `;

  function koreaIsDecember() {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', month: '2-digit'
      }).format(new Date()) === '12';
    } catch (_) { return new Date().getMonth() === 11; }
  }

  function inDecemberContext(el) {
    if (DECEMBER_RE.test((el.textContent || '').slice(0,250))) return true;
    const section = el.closest('[class*="hall"],[class*="hof"],section,article,.panel,.card');
    if (section && DECEMBER_RE.test((section.textContent || '').slice(0,1500))) return true;
    // The active hall during December may not print the month inside its title.
    return koreaIsDecember();
  }

  function looksLikeIcon(el) {
    if (!el || !el.matches) return false;
    const label = [el.getAttribute('class') || '', el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '', el.getAttribute('alt') || ''].join(' ');
    const txt = (el.textContent || '').trim();
    return /trophy|medal|crown|award|hof-icon|hall-icon/i.test(label) ||
      (txt.length > 0 && txt.length <= 8 && ALONE_ICON_RE.test(txt));
  }

  function wrapBareEmoji(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest('.' + ICON)) continue;
      if (!EMOJI_RE.test(node.nodeValue || '')) { EMOJI_RE.lastIndex = 0; continue; }
      EMOJI_RE.lastIndex = 0;
      nodes.push(node);
    }
    for (const textNode of nodes) {
      const text = textNode.nodeValue || '';
      const fragments = document.createDocumentFragment();
      let from = 0, match;
      EMOJI_RE.lastIndex = 0;
      while ((match = EMOJI_RE.exec(text))) {
        if (match.index > from) fragments.appendChild(document.createTextNode(text.slice(from, match.index)));
        const icon = document.createElement('span');
        icon.className = ICON;
        icon.textContent = match[0];
        fragments.appendChild(icon);
        from = match.index + match[0].length;
      }
      if (from < text.length) fragments.appendChild(document.createTextNode(text.slice(from)));
      textNode.replaceWith(fragments);
      EMOJI_RE.lastIndex = 0;
    }
  }

  function markTitle(el) {
    if (!el || el.closest(EXCLUDE)) return;
    el.classList.add(TEXT);
    // An emoji can appear in the same text node as "명예의 전당".
    wrapBareEmoji(el);
    // Also detect icon elements drawn as SVG, IMG, icon fonts or neighboring spans.
    for (const child of el.querySelectorAll('svg,img,i,span,[class*="icon"]')) {
      if (looksLikeIcon(child)) child.classList.add(ICON);
    }
    // Some layouts put the trophy immediately to the left of the title.
    for (const candidate of [el.previousElementSibling, el.nextElementSibling]) {
      if (looksLikeIcon(candidate)) candidate.classList.add(ICON);
    }
    const group = el.parentElement;
    if (group && group.children.length <= 5) {
      for (const child of group.children) {
        if (child !== el && looksLikeIcon(child)) child.classList.add(ICON);
      }
    }
  }

  function scan() {
    const root = document.querySelector('#app') || document.querySelector('main') || document.body;
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const matches = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(EXCLUDE)) continue;
      if (TITLE_RE.test(node.nodeValue || '') && (node.nodeValue || '').trim().length < 130) {
        matches.push(node);
      }
    }
    for (const textNode of matches) {
      const parent = textNode.parentElement;
      if (!parent || !inDecemberContext(parent)) continue;
      // Prefer the real heading, not an entire leaderboard card.
      const heading = parent.closest('h1,h2,h3,h4,h5,h6,[class*="heading"],[class*="title"]');
      if (heading && (heading.textContent || '').trim().length < 150) {
        markTitle(heading);
      } else if ((parent.textContent || '').trim().length < 130 &&
                 !parent.closest('a,button')) {
        markTitle(parent);
      }
    }
  }

  function init() {
    if (!document.getElementById(CSS_ID)) {
      const style = document.createElement('style');
      style.id = CSS_ID;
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
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else init();
})();
