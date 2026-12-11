/* BROTHERS TC · Hall of Fame: title + trophy/icon high-visibility blink (v4)
   Presentation-only. No Firebase reads/writes; no attendance/ranking changes.
   Use exactly one script tag:
   <script src="./brotherstc_december_hof_glow_v4.js?v=4" defer></script>
*/
(() => {
  'use strict';
  const STYLE_ID = 'btc-hof-blink-v4-style';
  const TITLE_CLASS = 'btc-hof-blink-v4-title';
  const ICON_CLASS = 'btc-hof-blink-v4-icon';
  const ROW_CLASS = 'btc-hof-blink-v4-row';
  const TITLE_RE = /명예\s*의\s*전당|hall\s*of\s*fame/i;
  const MONTH_RE = /(?:2026\s*[.\-/년]\s*12\s*월?|12\s*월|december)/i;
  const TROPHY_RE = /[🏆🥇🏅👑⭐🌟✨🎖]/u;
  const EMOJI_RE = /[🏆🥇🏅👑⭐🌟✨🎖]/gu;
  const IGNORE = 'nav,aside,footer,script,style,noscript,textarea';
  const css = `
    @keyframes btcHofV4Text {
      0%, 17%, 51%, 100% { opacity: 1; filter: brightness(1); text-shadow: none; }
      28%, 66% { opacity: .22; filter: brightness(1.45); text-shadow: 0 0 12px #c2ff5c; }
      36%, 74% { opacity: 1; filter: brightness(1.65); text-shadow: 0 0 11px #c2ff5c, 0 0 20px rgba(171,255,44,.7); }
    }
    @keyframes btcHofV4Icon {
      0%, 17%, 51%, 100% { opacity: 1; filter: drop-shadow(0 0 0 transparent) brightness(1); transform: scale(1); }
      28%, 66% { opacity: .10; filter: drop-shadow(0 0 2px #b6ff3b) brightness(.7); transform: scale(.87); }
      36%, 74% { opacity: 1; filter: drop-shadow(0 0 9px #b9ff40) drop-shadow(0 0 17px #b9ff40) brightness(1.45); transform: scale(1.2); }
    }
    /* Fallback when the icon is drawn by ::before/::after or is nested in an unknown wrapper:
       blink the smallest heading row containing the icon, not the full leaderboard. */
    @keyframes btcHofV4Row {
      0%, 17%, 51%, 100% { opacity: 1; filter: brightness(1); }
      28%, 66% { opacity: .13; filter: brightness(.85); }
      36%, 74% { opacity: 1; filter: brightness(1.55) drop-shadow(0 0 9px rgba(191,255,75,.9)); }
    }
    .${TITLE_CLASS} { animation: btcHofV4Text 2.9s ease-in-out infinite !important; }
    .${ICON_CLASS} { display: inline-block; transform-origin: center; animation: btcHofV4Icon 2.9s ease-in-out infinite !important; will-change: opacity, filter, transform; }
    .${ROW_CLASS} { animation: btcHofV4Row 2.9s ease-in-out infinite !important; }
    @media (prefers-reduced-motion: reduce) {
      .${TITLE_CLASS}, .${ICON_CLASS}, .${ROW_CLASS} { animation-duration: 7s !important; }
    }
  `;

  function eligible(text, element) {
    if (!TITLE_RE.test(text) || text.length > 155 || element.closest(IGNORE)) return false;
    // Restrict to the December hall card. Titles can omit the month inside their own text.
    if (MONTH_RE.test(text)) return true;
    const context = element.closest('[class*="hof"],[class*="hall"],section,article,.panel,.card');
    if (context && MONTH_RE.test((context.textContent || '').slice(0,1200))) return true;
    try { return new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',month:'2-digit'}).format(new Date()) === '12'; }
    catch (_) { return new Date().getMonth() === 11; }
  }

  function smallRect(el) {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.width < 1100 && r.height < 165;
  }

  function iconLike(el) {
    if (!el || el.nodeType !== 1) return false;
    const name = String(el.className?.baseVal || el.className || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('alt') || '');
    if (/trophy|medal|crown|award|hof[-_]?icon|hall[-_]?icon/i.test(name)) return true;
    if (['SVG','IMG','I'].includes(el.tagName) && smallRect(el)) return true;
    const value = (el.textContent || '').trim();
    return value.length < 12 && TROPHY_RE.test(value);
  }

  function wrapIconEmoji(container) {
    // Handle case like <h3>🏆 12월 명예의 전당</h3>.
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('.' + ICON_CLASS)) continue;
      if (TROPHY_RE.test(node.nodeValue || '')) nodes.push(node);
    }
    for (const textNode of nodes) {
      const str = textNode.nodeValue || '';
      const fragment = document.createDocumentFragment();
      let last = 0;
      for (const match of str.matchAll(EMOJI_RE)) {
        if (match.index > last) fragment.appendChild(document.createTextNode(str.slice(last, match.index)));
        const span = document.createElement('span');
        span.className = ICON_CLASS;
        span.textContent = match[0];
        fragment.appendChild(span);
        last = match.index + match[0].length;
      }
      if (last < str.length) fragment.appendChild(document.createTextNode(str.slice(last)));
      textNode.replaceWith(fragment);
    }
  }

  function nearestIcon(heading) {
    const headRect = heading.getBoundingClientRect();
    let scope = heading;
    const all = [];
    for (let i = 0; i < 5 && scope.parentElement; i++) {
      scope = scope.parentElement;
      const r = scope.getBoundingClientRect();
      if (r.height > 230 || r.width > 1400) break;
      const nodes = scope.querySelectorAll('svg,img,i,span,[class*="icon"],[class*="trophy"],[class*="award"],[class*="medal"]');
      for (const el of nodes) {
        if (heading.contains(el) || el.contains(heading) || el.closest(IGNORE) || !iconLike(el)) continue;
        const x = el.getBoundingClientRect();
        const centerY = x.top + x.height / 2;
        const dist = Math.abs(centerY - (headRect.top + headRect.height/2)) + Math.max(0,x.right - headRect.left) * 2;
        if (x.width > 0 && x.height > 0 && x.width < 150 && x.height < 150 && dist < 190) all.push({el,dist});
      }
      if (all.length) break;
    }
    all.sort((a,b)=>a.dist-b.dist);
    return all[0]?.el || null;
  }

  function findHeaderRow(heading, icon) {
    // Common ancestor of title and icon: guaranteed to blink icon even if it's rendered via CSS.
    if (icon) {
      let el = heading;
      for (let i=0; i<6 && el; i++, el=el.parentElement) {
        if (el.contains(icon) && smallRect(el) && (el.textContent||'').length < 260) return el;
      }
    }
    // No accessible icon found: usually an icon from ::before or a background in title's parent.
    for (const el of [heading.parentElement, heading.parentElement?.parentElement, heading]) {
      if (el && smallRect(el) && (el.textContent||'').length < 230) return el;
    }
    return heading;
  }

  function apply(heading) {
    if (heading.classList.contains(TITLE_CLASS)) return;
    wrapIconEmoji(heading);
    let icon = [...heading.querySelectorAll('span,img,svg,i')].find(el=>iconLike(el));
    if (!icon) icon = nearestIcon(heading);
    if (icon) icon.classList.add(ICON_CLASS);
    heading.classList.add(TITLE_CLASS);
    const row = findHeaderRow(heading, icon);
    // Apply the row pulse to make the original icon unmistakably blink, even if its DOM differs.
    if (row && row!==heading) row.classList.add(ROW_CLASS);
    // If title itself is the only row, its text already blinks and bare-emoji is wrapped above.
  }

  function scan() {
    const root = document.getElementById('app') || document.querySelector('main') || document.body;
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const headings = new Set();
    let node;
    while ((node = walker.nextNode())) {
      const text = (node.nodeValue || '').trim();
      if (!TITLE_RE.test(text)) continue;
      const parent = node.parentElement;
      if (!parent || !eligible(text,parent)) continue;
      const h = parent.closest('h1,h2,h3,h4,h5,h6,[class*="hof-title"],[class*="hall-title"],[class*="heading"]') || parent;
      if ((h.textContent||'').length < 180) headings.add(h);
    }
    for (const h of headings) apply(h);
  }

  function init() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = css;
      document.head.appendChild(style);
    }
    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(()=>{queued=false;scan();});
    };
    schedule();
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
