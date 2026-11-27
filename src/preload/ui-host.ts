// Our UI (titlebar, settings, toasts) lives in a shadow root so Discord and BD theme CSS can't reach it.
import { webFrame } from 'electron';
import { whenRoot } from './core';

export const TITLEBAR_H = 32;

let shadow: ShadowRoot | null = null;
const waiters: ((s: ShadowRoot) => void)[] = [];

// push Discord below our titlebar; insertCSS applies before the page renders.
webFrame.insertCSS(`
  html { --mdc-titlebar-h: ${TITLEBAR_H}px; }
  #app-mount { position: fixed !important; top: var(--mdc-titlebar-h) !important; left: 0 !important;
    right: 0 !important; bottom: 0 !important; width: auto !important; height: auto !important; }
  #mdc-ui { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; contain: layout style; }
`);

export function getShadow(fn: (s: ShadowRoot) => void) {
  if (shadow) fn(shadow); else waiters.push(fn);
}

whenRoot((root) => {
  const host = document.createElement('div');
  host.id = 'mdc-ui';
  shadow = host.attachShadow({ mode: 'closed' });
  root.appendChild(host);
  // put it back if something removes it
  new MutationObserver(() => { if (!host.isConnected) root.appendChild(host); }).observe(root, { childList: true });
  for (const w of waiters.splice(0)) w(shadow);
});

export function addShadowStyle(css: string) {
  getShadow((s) => {
    const st = document.createElement('style');
    st.textContent = css;
    s.appendChild(st);
  });
}

addShadowStyle(`
  .toasts { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
  .toast { pointer-events: auto; background: rgba(24,25,30,.92); color: #eee; font: 13px/1.4 "gg sans","Segoe UI",sans-serif;
    padding: 10px 14px; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.35); border: 1px solid rgba(255,255,255,.08);
    animation: mdc-toast-in .28s cubic-bezier(.2,.8,.2,1) both; max-width: 360px; }
  .toast.out { animation: mdc-toast-out .22s ease both; }
  .toast.err { border-color: rgba(240,71,71,.5); }
  @keyframes mdc-toast-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
  @keyframes mdc-toast-out { to { opacity: 0; transform: translateY(6px); } }
`);
let toastBox: HTMLDivElement | null = null;
export function toast(text: string, kind: 'info' | 'err' = 'info', ms = 3200) {
  getShadow((s) => {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; s.appendChild(toastBox); }
    const t = document.createElement('div');
    t.className = 'toast' + (kind === 'err' ? ' err' : '');
    t.textContent = text;
    toastBox.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 240); }, ms);
  });
}
