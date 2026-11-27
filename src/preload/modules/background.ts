// Background under Discord: image / GIF / video / animated scene. Dim, blur, scale.
// Sliders only touch CSS variables. Also: click ripple and mouse parallax.
import { assetUrl, Settings } from '../../shared/types';
import { S } from '../../shared/selectors';
import { getSettings, Module, setStyle, setVars, whenRoot } from '../core';
import { SCENE_CSS, SCENES, SceneHandle } from './scenes';

let layer: HTMLDivElement | null = null;
let media: HTMLElement | null = null;
let scene: SceneHandle | null = null;
let current = '';

const CSS = `
  html, body { background: transparent !important; }
  ${S.appMount} { z-index: 1; background: transparent !important; }
  #mdc-bg { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; background: #0e0f12; contain: strict; }
  #mdc-bg > .m { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
    transform: scale(calc(var(--mdc-bg-scale, 1) + var(--mdc-bg-blur-pad, 0)));
    filter: blur(var(--mdc-bg-blur, 0px)); will-change: transform; opacity: 0;
    transition: opacity .6s ease; backface-visibility: hidden; }
  /* blurring a moving scene would re-rasterize it every frame, scenes are soft already */
  #mdc-bg > .m.scene { filter: none; }
  #mdc-bg > .m.on { opacity: 1; }
  #mdc-bg > .dim { position: absolute; inset: 0; background: #000; opacity: var(--mdc-bg-dim, .4); }
  /* window minimized or in the tray: nothing to animate */
  #mdc-bg.paused, #mdc-bg.paused * { animation-play-state: paused !important; }
  ${SCENE_CSS}
`;

function vars(s: Settings) {
  const b = s.theme.background;
  setVars({
    '--mdc-bg-dim': String(b.dim / 100),
    '--mdc-bg-blur': `${b.blur}px`,
    // blur makes the edges transparent, scale up a bit to hide them
    '--mdc-bg-blur-pad': String(b.blur > 0 ? Math.min(0.15, b.blur / 220) : 0),
    '--mdc-bg-scale': String(b.scale / 100),
  });
}

function setMedia(s: Settings) {
  const b = s.theme.background;
  const key = b.type === 'none' || !b.asset ? '' : `${b.type}:${b.asset}`;
  if (key === current || !layer) return;
  current = key;
  const old = media;
  media = null;
  // stop the previous scene's loops/listeners (it fades out on its own)
  const oldScene = scene;
  scene = null;
  if (oldScene?.dispose) setTimeout(() => oldScene.dispose!(), 650);
  const swap = (el: HTMLElement) => {
    el.classList.add('on');
    if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 650); }
  };
  if (!key) {
    if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 650); }
    return;
  }
  if (b.type === 'scene') {
    const def = SCENES[b.asset];
    if (!def) return;
    scene = def.build();
    const el = scene.el;
    el.classList.add('m');
    layer.insertBefore(el, layer.querySelector('.dim'));
    media = el;
    // next tick so the opacity transition actually runs
    setTimeout(() => swap(el), 30);
    return;
  }
  const el = b.type === 'video'
    ? Object.assign(document.createElement('video'), { autoplay: true, loop: true, muted: true, playsInline: true })
    : document.createElement('img');
  el.className = 'm';
  if (el instanceof HTMLVideoElement) el.setAttribute('disablepictureinpicture', '');
  el.addEventListener(el instanceof HTMLVideoElement ? 'loadeddata' : 'load', () => swap(el), { once: true });
  el.addEventListener('error', () => console.error('[MDC] background failed to load', b.asset), { once: true });
  el.src = assetUrl(b.asset);
  layer.insertBefore(el, layer.querySelector('.dim'));
  media = el;
}

function onVisibility() {
  layer?.classList.toggle('paused', document.hidden);
  if (media instanceof HTMLVideoElement) {
    if (document.hidden) media.pause(); else media.play().catch(() => {});
  }
}

let active = 0;
function fxEl(cls: string, x: number, y: number, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  if (!layer) return;
  const e = document.createElement('div');
  e.className = `fx ${cls}`;
  e.style.left = `${x}px`;
  e.style.top = `${y}px`;
  layer.insertBefore(e, layer.querySelector('.dim'));
  active++;
  e.animate(frames, { easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards', ...opts }).finished.finally(() => { e.remove(); active--; });
}

function onPointerDown(e: PointerEvent) {
  const s = getSettings();
  if (!layer || !s.fx.ripple || s.reduceMotion || e.button !== 0 || active > 40) return;
  const { clientX: x, clientY: y } = e;
  try { scene?.click?.(x, y); } catch (err) { console.error('[MDC] scene click', err); }
  if (scene?.click && current.endsWith(':slipstream')) return; // the lines are the reaction there
  fxEl('ripple', x, y, [{ transform: 'scale(.05)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 900 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * .4;
    const d = 60 + Math.random() * 90;
    fxEl('spark-dot', x, y, [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(.2)`, opacity: 0 },
    ], { duration: 650 + Math.random() * 300 });
  }
}

let lastMove = 0;
function onPointerMove(e: PointerEvent) {
  const now = performance.now();
  if (now - lastMove < 60 || !layer) return;
  lastMove = now;
  const s = getSettings();
  const on = s.fx.parallax && !s.reduceMotion;
  const x = on ? (e.clientX / innerWidth - 0.5) * -28 : 0;
  const y = on ? (e.clientY / innerHeight - 0.5) * -18 : 0;
  layer.style.setProperty('--mdc-px', `${x.toFixed(1)}px`);
  layer.style.setProperty('--mdc-py', `${y.toFixed(1)}px`);
}

export const backgroundModule: Module = {
  id: 'background',
  name: 'Фон',
  enabled: (s) => s.modules.background,
  start(s) {
    setStyle('background', CSS);
    vars(s);
    whenRoot((root) => {
      if (!layer) {
        layer = document.createElement('div');
        layer.id = 'mdc-bg';
        layer.append(Object.assign(document.createElement('div'), { className: 'dim' }));
      }
      root.insertBefore(layer, root.firstChild);
      current = '';
      setMedia(s);
    });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
  },
  update(s) { vars(s); setMedia(s); },
  stop() {
    setStyle('background', null);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointermove', onPointerMove, true);
    layer?.remove();
    layer?.querySelectorAll('.m, .fx').forEach((m) => m.remove());
    scene?.dispose?.();
    scene = null;
    media = null;
    current = '';
  },
};
