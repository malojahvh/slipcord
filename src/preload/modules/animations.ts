// Only transform/opacity are animated. JS animations go through element.animate() so React
// rewriting className can't cut them off.
import { Settings } from '../../shared/types';
import { each, S } from '../../shared/selectors';
import { getSettings, Module, reportModuleError, setStyle, whenBody } from '../core';
import { getShadow, addShadowStyle } from '../ui-host';

const EASE = 'cubic-bezier(.2,.8,.2,1)';
const CASCADE_MAX = 8;
const SPRING = 'cubic-bezier(.18,1.35,.4,1)';

const FULL_CSS = `
  ${each(S.guildIconHost, ` ${S.guildIconInner}`)} { transition: transform .22s ${EASE}; transform-origin: center; }
  ${each(S.guildIconHost, `:hover ${S.guildIconInner}`)} { transform: scale(1.08); }
  ${each(S.guildIconHost, `:active ${S.guildIconInner}`)} { transform: scale(.94); transition-duration: .08s; }

  ${S.channelLink} { transition: transform .2s ${EASE}; }
  ${each(S.channelLink, ':hover')} { transform: translateX(4px); }

  /* animated messages get their own layer for a moment; the input must stay on top of them */
  ${S.chatForm} { position: relative; z-index: 3; }

  button${'[class*="button_"]'} { transition: transform .15s ${EASE}; }
  button${'[class*="button_"]'}:active { transform: scale(.96); }

  ${S.menu} { animation: mdc-pop .2s ${SPRING} both; transform-origin: top center; }
  ${S.popoutDialog} { animation: mdc-pop .24s ${SPRING} both; }
  ${S.tooltipEl} { animation: mdc-fade-up .16s ${EASE} both; }

  @keyframes mdc-pop { from { opacity: 0; transform: scale(.94) translateY(-6px); } to { opacity: 1; transform: none; } }
  @keyframes mdc-fade-up { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
`;

const REDUCED_CSS = `
  ${S.menu}, ${S.popoutDialog} { animation: mdc-fade .1s linear both; }
  @keyframes mdc-fade { from { opacity: 0; } to { opacity: 1; } }
`;

let reduced = false;
let observer: MutationObserver | null = null;
let io: IntersectionObserver | null = null;
let seen = new Set<string>();
let lastPath = '';
let sendAt = 0;
let reducedUiStyle: HTMLStyleElement | null = null;

const fx = () => getSettings().fx;

function animate(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  try { return el.animate(frames, { easing: EASE, fill: 'backwards', ...opts }); } catch { return null; }
}

function onIntersect(entries: IntersectionObserverEntry[]) {
  const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
  // scrolling up through history: messages come from above, otherwise from below
  const mid = innerHeight / 2;
  // each animated message is a GPU layer for a moment, so only the last few cascade
  const firstAnimated = Math.max(0, visible.length - CASCADE_MAX);
  visible.forEach((e, idx) => {
    const li = e.target as HTMLElement;
    io?.unobserve(li);
    if (seen.has(li.id)) return;
    seen.add(li.id);
    if (reduced || !fx().scrollReveal || fx().perf || idx < firstAnimated) return;
    const i = idx - firstAnimated;
    const fromTop = visible.length < 6 && e.boundingClientRect.top < mid;
    animate(li, [
      { opacity: 0, transform: `translateY(${fromTop ? -22 : 26}px) scale(.97)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 480, delay: Math.min(i * 34, 380), easing: SPRING });
  });
}

function watchMessage(li: Element) {
  if (seen.has(li.id)) return;
  io?.observe(li);
}

let sideIo: IntersectionObserver | null = null;
let sideSeen = new WeakSet<Element>();

function onSideIntersect(entries: IntersectionObserverEntry[]) {
  const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
  visible.forEach((e, i) => {
    const el = e.target;
    sideIo?.unobserve(el);
    if (sideSeen.has(el)) return;
    sideSeen.add(el);
    if (reduced || !fx().scrollReveal || fx().perf) return;
    const isGuild = el.matches(S.guildItem);
    animate(el, isGuild
      ? [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'none' }]
      : [{ opacity: 0, transform: 'translateX(-18px)' }, { opacity: 1, transform: 'none' }],
    { duration: isGuild ? 420 : 380, delay: Math.min(i * 22, 300), easing: isGuild ? SPRING : EASE });
  });
}

function onClickRow(e: MouseEvent) {
  if (reduced) return;
  const row = (e.target as Element | null)?.closest?.(S.channelRow);
  if (row) animate(row, [{ transform: 'scale(.96)' }, { transform: 'scale(1.015)' }, { transform: 'none' }], { duration: 320, easing: SPRING, fill: 'none' });
}

function onRoute() {
  const path = location.pathname;
  if (path === lastPath) return;
  lastPath = path;
  // Discord reuses the message list between DMs, so reset the cascade on every route change
  seen = new Set();
  scheduleScan();
}

addShadowStyle(`
  .mdc-send-glow { position: fixed; pointer-events: none; border-radius: 14px;
    box-shadow: 0 0 0 2px var(--mdc-accent-ui, #7c6cff), 0 0 28px var(--mdc-accent-ui, #7c6cff); }
`);

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  const t = e.target as HTMLElement | null;
  if (!t?.closest?.(S.chatInput)) return;
  if (!(t.textContent ?? '').trim()) return;
  sendAt = performance.now();
  if (reduced || !fx().sendFx) return;
  const box = t.closest(S.chatInputBox) ?? t;
  const r = box.getBoundingClientRect();
  getShadow((sh) => {
    const g = document.createElement('div');
    g.className = 'mdc-send-glow';
    Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    sh.appendChild(g);
    g.animate([{ opacity: .9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.035, 1.25)' }], { duration: 520, easing: EASE })
      .finished.finally(() => g.remove());
  });
  animate(box, [{ transform: 'scale(1)' }, { transform: 'scale(.985)' }, { transform: 'scale(1)' }], { duration: 260 });
}

function isLastMessage(li: Element) {
  let next = li.nextElementSibling;
  while (next && !next.matches(S.messageItem)) next = next.nextElementSibling;
  return !next;
}

// Opening a chat adds thousands of nodes. The callback only looks at directly added messages,
// everything else is found by one page-wide scan at most every 50ms.
let scanTimer: ReturnType<typeof setTimeout> | null = null;
let knownList: Element | null = null;
let sideQueued = new WeakSet<Element>();

function scan() {
  scanTimer = null;
  try {
    const list = document.querySelector(S.messageList);
    if (list && list !== knownList) {
      knownList = list;
      seen = new Set(); // a chat was opened: cascade again every time
      if (!reduced) animate(list, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    }
    document.querySelectorAll(S.messageItem).forEach(watchMessage);
    if (sideIo) {
      document.querySelectorAll(`${S.guildItem}, ${S.channelRow}`).forEach((el) => {
        if (sideSeen.has(el) || sideQueued.has(el)) return;
        sideQueued.add(el);
        sideIo!.observe(el);
      });
    }
  } catch (e) {
    reportModuleError('animations', e);
  }
}

function scheduleScan() {
  if (!scanTimer) scanTimer = setTimeout(scan, 50);
}

function onMutations(muts: MutationRecord[]) {
  try {
    onRoute();
    const fresh: Element[] = [];
    for (const m of muts) {
      for (const n of Array.from(m.addedNodes)) {
        if (n instanceof HTMLElement && n.matches(S.messageItem)) fresh.push(n);
      }
    }
    scheduleScan();
    for (const li of fresh) {
      // one message added at the bottom = it just arrived
      if (fresh.length <= 2 && isLastMessage(li) && !seen.has(li.id)) {
        seen.add(li.id);
        if (reduced) { animate(li, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); continue; }
        const mine = performance.now() - sendAt < 4000;
        if (mine && fx().sendFx) {
          sendAt = 0;
          animate(li, [
            { opacity: 0, transform: 'translateY(36px) scale(.94)' },
            { opacity: 1, transform: 'none' },
          ], { duration: 520, easing: SPRING });
        } else {
          animate(li, [{ opacity: 0, transform: 'translateY(14px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 380 });
        }
        continue;
      }
    }
    if (seen.size > 8000) seen = new Set(); // memory guard, worst case a few old messages animate again
  } catch (e) {
    reportModuleError('animations', e);
  }
}

function apply(s: Settings) {
  reduced = s.reduceMotion;
  setStyle('animations', reduced ? REDUCED_CSS : FULL_CSS);
}

// "Reduce motion" also applies to the client's own UI
function setUiReduced(on: boolean) {
  getShadow((sh) => {
    if (on && !reducedUiStyle) {
      reducedUiStyle = document.createElement('style');
      reducedUiStyle.textContent = '*, *::before, *::after { transition-duration: .01ms !important; animation-duration: .01ms !important; }';
      sh.appendChild(reducedUiStyle);
    } else if (!on && reducedUiStyle) {
      reducedUiStyle.remove();
      reducedUiStyle = null;
    }
  });
}

export const animationsModule: Module = {
  id: 'animations',
  name: 'Анимации',
  enabled: (s) => s.modules.animations,
  start(s) {
    apply(s);
    lastPath = location.pathname;
    whenBody(() => {
      io = new IntersectionObserver(onIntersect, { threshold: 0.01 });
      sideIo = new IntersectionObserver(onSideIntersect, { threshold: 0.05 });
      // messages already on screen at startup count as seen
      document.querySelectorAll(S.messageItem).forEach((li) => seen.add(li.id));
      knownList = document.querySelector(S.messageList);
      scan();
      observer = new MutationObserver(onMutations);
      observer.observe(document.body, { childList: true, subtree: true });
      document.addEventListener('keydown', onKeyDown, true);
      document.addEventListener('click', onClickRow, true);
    });
  },
  update(s) { apply(s); },
  stop() {
    setStyle('animations', null);
    observer?.disconnect();
    io?.disconnect();
    sideIo?.disconnect();
    observer = null;
    io = null;
    sideIo = null;
    seen = new Set();
    sideSeen = new WeakSet();
    sideQueued = new WeakSet();
    knownList = null;
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('click', onClickRow, true);
  },
};

export function syncUiMotion(s: Settings) { setUiReduced(s.reduceMotion); }
