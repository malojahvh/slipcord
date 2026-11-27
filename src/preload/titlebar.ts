import { h, ipc, startup } from './core';
import { addShadowStyle, getShadow } from './ui-host';
import { LOGO_SVG } from '../shared/logo-svg';

const icon = (d: string, vb = '0 0 12 12') => {
  const s = `<svg viewBox="${vb}" width="12" height="12" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>`;
  const span = document.createElement('span');
  span.innerHTML = s; // static markup, no user data
  return span.firstElementChild!;
};

const ICON_MIN = 'M1.5 6.5h9';
const ICON_MAX = 'M2 2h8v8H2z';
const ICON_RESTORE = 'M3.5 3.5h6v6h-6zM5 3.5V2h5.5v5.5H9.5';
const ICON_CLOSE = 'M2 2l8 8M10 2l-8 8';

addShadowStyle(`
  /* follows the theme: same tint and transparency as the glass panels, the live background shows through */
  .tb { position: fixed; top: 0; left: 0; right: 0; height: var(--mdc-titlebar-h); display: flex; align-items: center;
    background: rgb(var(--mdc-glass-rgb, 16 17 20) / calc(var(--mdc-glass-a, .88) * .8 + .12));
    backdrop-filter: var(--mdc-glass-filter, none); color: #e6e7ec;
    font: 600 12px/1 "gg sans","Segoe UI",system-ui,sans-serif; -webkit-app-region: drag; pointer-events: auto;
    user-select: none; }
  .tb::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px; overflow: hidden;
    background: linear-gradient(90deg, transparent 0%, var(--mdc-accent-ui, #7c6cff) 30%, #fff 50%, var(--mdc-accent-ui, #7c6cff) 70%, transparent 100%);
    background-size: 200% 100%; opacity: .55; }
  .tb .shine { position: absolute; left: 0; bottom: 0; width: 30%; height: 1px; pointer-events: none;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.9), transparent);
    animation: tb-shine 7s ease-in-out infinite; will-change: transform; }
  @keyframes tb-shine { 0% { transform: translateX(-100%); opacity: 0; } 15% { opacity: 1; } 60%, 100% { transform: translateX(400%); opacity: 0; } }
  .tb .logo { width: 18px; height: 18px; margin: 0 8px 0 10px; flex: none; display: block; }
  .tb .logo svg { width: 100%; height: 100%; display: block; }
  .tb .title { opacity: .85; letter-spacing: .2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tb .spacer { flex: 1; }
  .tb .btn { -webkit-app-region: no-drag; width: 46px; height: 100%; display: grid; place-items: center; color: inherit;
    background: transparent; border: 0; padding: 0; cursor: default; position: relative; }
  .tb .btn::before { content: ""; position: absolute; inset: 0; background: rgba(255,255,255,.08); opacity: 0;
    transition: opacity .14s ease; }
  .tb .btn:hover::before { opacity: 1; }
  .tb .btn svg { position: relative; transition: transform .18s cubic-bezier(.2,.8,.2,1); }
  .tb .btn.close::before { background: #e81123; }
  .tb .btn.close:hover { color: #fff; }
  .tb .btn.gear { width: 38px; }
  .tb .btn.gear:hover svg { transform: rotate(45deg); }
  .tb .btn:active svg { transform: scale(.9); }
`);

export function mountTitlebar(onSettings: () => void) {
  const maxBtn = h('button', { class: 'btn', title: 'Развернуть', onClick: () => ipc.send('win:maximize') });
  const setMax = (m: boolean) => {
    maxBtn.replaceChildren(icon(m ? ICON_RESTORE : ICON_MAX));
    maxBtn.title = m ? 'Восстановить' : 'Развернуть';
  };
  setMax(startup.isMaximized);
  ipc.on('win:state', (s: { maximized: boolean }) => setMax(s.maximized));

  const gear = h('button', { class: 'btn gear', title: 'Оформление (Ctrl+Shift+S)', onClick: onSettings });
  gear.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>';

  const logo = h('div', { class: 'logo' });
  logo.innerHTML = LOGO_SVG;
  const bar = h('div', { class: 'tb' },
    h('div', { class: 'shine' }),
    logo,
    h('div', { class: 'title' }, 'Slipcord'),
    h('div', { class: 'spacer' }),
    gear,
    h('button', { class: 'btn', title: 'Свернуть', onClick: () => ipc.send('win:minimize') }, icon(ICON_MIN)),
    maxBtn,
    h('button', { class: 'btn close', title: 'Закрыть', onClick: () => ipc.send('win:close') }, icon(ICON_CLOSE)),
  );
  getShadow((s) => s.appendChild(bar));
}
