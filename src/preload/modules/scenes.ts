// Animated backgrounds for built-in themes. DOM + CSS scenes animate only transform/opacity;
// the Slipstream scene is a canvas port of the maloja.codes corner lines.
// Every scene can react to clicks (click) and must clean up after itself (dispose).

export interface SceneHandle { el: HTMLElement; click?(x: number, y: number): void; dispose?(): void; }
export const SCENES: Record<string, { title: string; build(): SceneHandle }> = {};

const el = (cls: string, style: Record<string, string> = {}, children: HTMLElement[] = []) => {
  const e = document.createElement('div');
  e.className = cls;
  // custom properties (--x) are ignored by plain assignment, they need setProperty
  for (const [k, v] of Object.entries(style)) {
    if (k.startsWith('--')) e.style.setProperty(k, v); else (e.style as unknown as Record<string, string>)[k] = v;
  }
  e.append(...children);
  return e;
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** One-shot element: added to root, animated, removed. */
function burst(root: HTMLElement, cls: string, x: number, y: number, frames: Keyframe[], opts: KeyframeAnimationOptions, style: Record<string, string> = {}) {
  const e = el(cls, { left: `${x}px`, top: `${y}px`, ...style });
  root.appendChild(e);
  const a = e.animate(frames, { easing: EASE, fill: 'forwards', ...opts });
  a.finished.finally(() => e.remove());
}

export const SCENE_CSS = `
  #mdc-bg .scene { position: absolute; inset: 0; overflow: hidden; }
  #mdc-bg .par { position: absolute; inset: -40px; transform: translate3d(var(--mdc-px, 0px), var(--mdc-py, 0px), 0);
    transition: transform .9s cubic-bezier(.2,.8,.2,1); will-change: transform; }
  #mdc-bg .fx { position: absolute; pointer-events: none; will-change: transform, opacity; }

  /* ---------- liquid ---------- */
  .scene.liquid { background: radial-gradient(120% 90% at 20% 10%, #1b2a6b 0%, #0b1030 55%, #060816 100%); }
  .liquid .blob { position: absolute; border-radius: 50%; will-change: transform;
    animation: mdc-drift var(--d) ease-in-out infinite alternate; }
  @keyframes mdc-drift {
    0% { transform: translate3d(0,0,0) scale(1); }
    33% { transform: translate3d(var(--x1), var(--y1), 0) scale(var(--s1)); }
    66% { transform: translate3d(var(--x2), var(--y2), 0) scale(var(--s2)); }
    100% { transform: translate3d(calc(var(--x1) * -1), var(--y2), 0) scale(1.1); }
  }
  .liquid .sheen { position: absolute; inset: 0; background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,.07) 45%, transparent 60%);
    animation: mdc-sheen 11s ease-in-out infinite; }
  @keyframes mdc-sheen { 0%, 100% { transform: translateX(-30%); opacity: .4; } 50% { transform: translateX(30%); opacity: 1; } }
  .liquid .drop { width: 520px; height: 520px; margin: -260px 0 0 -260px; border-radius: 50%;     background: radial-gradient(circle, var(--c) 0%, transparent 65%); }

  /* ---------- sakura ---------- */
  .scene.sakura { background: linear-gradient(180deg, #2a1838 0%, #5a2d55 38%, #c8668a 72%, #f3a6b8 100%); }
  .sakura .moon { position: absolute; width: 340px; height: 340px; right: 12%; top: 10%; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,240,245,.95) 0 30%, rgba(255,200,220,.35) 45%, transparent 70%);
    animation: mdc-glow 8s ease-in-out infinite alternate; }
  @keyframes mdc-glow { from { opacity: .75; transform: scale(.97); } to { opacity: 1; transform: scale(1.03); } }
  .sakura .hills { position: absolute; left: -5%; right: -5%; bottom: 0; height: 34%; }
  .petal { width: var(--w); height: calc(var(--w) * .72); border-radius: 70% 0 70% 0;
    background: linear-gradient(135deg, #ffe3ee, #ff9cbf); opacity: .92; }
  #mdc-bg .particles { position: absolute; inset: 0; width: 100%; height: 100%; }

  /* ---------- stars (aurora, midnight, neon) ---------- */
  .stars { position: absolute; inset: 0; }
  /* one element per group, the stars themselves are its box-shadows: 4 layers instead of hundreds */
  .star-group { position: absolute; left: 0; top: 0; width: 2px; height: 2px; border-radius: 50%; background: transparent;
    animation: mdc-twinkle var(--d) ease-in-out infinite alternate; animation-delay: var(--delay); }
  .star-group.square { width: 4px; height: 4px; border-radius: 0; animation-timing-function: steps(2, jump-none); }
  @keyframes mdc-twinkle { from { opacity: .25; } to { opacity: 1; } }

  /* ---------- aurora ---------- */
  .scene.aurora { background: linear-gradient(180deg, #030712 0%, #071a2c 50%, #0a2a33 70%, #04121a 100%); }
  .aurora .band { position: absolute; left: -20%; width: 140%; height: 46%; border-radius: 50%;     will-change: transform, opacity; animation: mdc-wave var(--d) ease-in-out infinite alternate; }
  @keyframes mdc-wave {
    0% { transform: translate3d(-8%, 0, 0) skewX(-14deg) scaleY(.75); opacity: .5; }
    50% { transform: translate3d(2%, -6%, 0) skewX(6deg) scaleY(1.2); opacity: 1; }
    100% { transform: translate3d(8%, -2%, 0) skewX(14deg) scaleY(.9); opacity: .7; }
  }
  .aurora .mountains { position: absolute; left: -2%; right: -2%; bottom: 0; height: 38%; }
  .aurora .reflect { position: absolute; left: 0; right: 0; bottom: 0; height: 14%; transform: scaleY(-1); opacity: .25; filter: blur(3px);
    background: radial-gradient(60% 80% at 50% 100%, rgba(64,255,190,.6), transparent 70%); animation: mdc-glow 6s ease-in-out infinite alternate; }
  .aurora .pillar { width: 160px; height: 100vh; margin-left: -80px; top: 0 !important; border-radius: 80px;     background: linear-gradient(180deg, transparent, rgba(64,255,190,.55) 40%, rgba(120,120,255,.35) 70%, transparent); }

  /* ---------- midnight ---------- */
  .scene.midnight { background: radial-gradient(120% 80% at 50% 0%, #1a2452 0%, #0a0f26 55%, #04060f 100%); }
  .midnight .nebula { position: absolute; border-radius: 50%; will-change: transform, opacity;
    animation: mdc-nebula var(--d) ease-in-out infinite alternate; }
  @keyframes mdc-nebula {
    from { transform: translate3d(-4vw, 2vh, 0) scale(.9); opacity: .45; }
    to { transform: translate3d(5vw, -3vh, 0) scale(1.15); opacity: .85; }
  }
  .midnight .shoot { position: absolute; width: 200px; height: 2px; border-radius: 2px; transform-origin: left center;
    background: linear-gradient(90deg, rgba(255,255,255,.95), transparent); opacity: 0;
    animation: mdc-shoot var(--d) ease-in infinite; animation-delay: var(--delay); }
  @keyframes mdc-shoot {
    0%, 80% { opacity: 0; transform: rotate(var(--a)) translateX(0); }
    83% { opacity: 1; }
    100% { opacity: 0; transform: rotate(var(--a)) translateX(700px); }
  }
  .midnight .shoot-once { width: 220px; height: 2px; border-radius: 2px; transform-origin: left center;
    background: linear-gradient(90deg, rgba(255,255,255,1), rgba(160,190,255,.4), transparent); }

  /* ---------- synthwave / neon ---------- */
  .scene.neon { background: linear-gradient(180deg, #0c0221 0%, #2b0a4a 45%, #5c1068 62%, #120226 62.2%, #0a0118 100%); }
  .neon .sun { position: absolute; left: 50%; top: 22%; width: 380px; height: 380px; margin-left: -190px; border-radius: 50%;
    background: linear-gradient(180deg, #ffe066 0%, #ff8a3d 45%, #ff2e88 100%);
    mask-image: linear-gradient(180deg, #000 0 54%, transparent 54% 58%, #000 58% 66%, transparent 66% 70%, #000 70% 77%,
      transparent 77% 82%, #000 82% 88%, transparent 88% 94%, #000 94%);
    animation: mdc-pulse 4s ease-in-out infinite; }
  @keyframes mdc-pulse { 0%, 100% { transform: scale(1); opacity: .9; } 50% { transform: scale(1.04); opacity: 1; } }
  .neon .halo { position: absolute; left: 50%; top: 22%; width: 640px; height: 640px; margin: -130px 0 0 -320px; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,46,136,.45), transparent 62%); animation: mdc-pulse 4s ease-in-out infinite; }
  .neon .floor { position: absolute; left: 0; right: 0; top: 62%; bottom: 0; perspective: 300px; perspective-origin: 50% 0; overflow: hidden; }
  .neon .grid { position: absolute; left: -100%; right: -100%; top: 0; height: 400%; transform-origin: top center;
    transform: rotateX(70deg); transform-style: preserve-3d; overflow: hidden; }
  .neon .grid-move { position: absolute; left: 0; right: 0; top: -60px; bottom: 0; will-change: transform;
    background-image: linear-gradient(rgba(255,62,242,.8) 2px, transparent 2px), linear-gradient(90deg, rgba(255,62,242,.8) 2px, transparent 2px);
    background-size: 60px 60px; animation: mdc-grid 1.2s linear infinite; }
  @keyframes mdc-grid { from { transform: translateY(0); } to { transform: translateY(60px); } }
  .neon .haze { position: absolute; left: 0; right: 0; top: 54%; height: 16%; background: linear-gradient(180deg, transparent, rgba(255,46,136,.35), transparent); }
  .neon .spark { position: absolute; bottom: 30%; width: 3px; height: 3px; border-radius: 50%; background: #ff9bf6;
    box-shadow: 0 0 8px #ff3df2; animation: mdc-rise var(--d) linear infinite; animation-delay: var(--delay); }
  @keyframes mdc-rise { from { transform: translate3d(0, 0, 0); opacity: 0; } 15% { opacity: 1; } to { transform: translate3d(var(--dx), -70vh, 0); opacity: 0; } }
  .neon .ring { width: 300px; height: 300px; margin: -150px 0 0 -150px; border-radius: 50%; border: 3px solid #ff3df2;
    box-shadow: 0 0 30px #ff3df2, inset 0 0 30px #ff3df2; }

  /* ---------- 8-bit ---------- */
  .scene.pixel { background: linear-gradient(180deg, #120f2e 0%, #1d1a4a 50%, #3a2a6a 75%, #5a3a7a 100%); image-rendering: pixelated; }
  @keyframes mdc-blink { 0% { opacity: .2; } 100% { opacity: 1; } }
  .pixel .pmoon { position: absolute; right: 14%; top: 12%; width: 96px; height: 96px; background: #f5e6a8;
    clip-path: polygon(25% 0, 75% 0, 75% 8%, 92% 8%, 92% 25%, 100% 25%, 100% 75%, 92% 75%, 92% 92%, 75% 92%, 75% 100%, 25% 100%, 25% 92%, 8% 92%, 8% 75%, 0 75%, 0 25%, 8% 25%, 8% 8%, 25% 8%);
    animation: mdc-blink 3s steps(2, jump-none) infinite alternate; }
  .pixel .layer { position: absolute; left: 0; width: 200%; display: flex; will-change: transform; animation: mdc-scroll var(--d) linear infinite; }
  .pixel .layer svg { width: 50%; height: 100%; flex: none; shape-rendering: crispEdges; }
  @keyframes mdc-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
  .pixel .pbit { width: 8px; height: 8px; }

  /* ---------- Slipstream (canvas) ---------- */
  .scene.slipstream { background: #000; }
  .slipstream canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: .95; filter: blur(.8px); }

  /* ---------- generic click effects ---------- */
  #mdc-bg .ripple { width: 520px; height: 520px; margin: -260px 0 0 -260px; border-radius: 50%;
    border: 3px solid rgb(from var(--mdc-accent-ui, #7c6cff) r g b / .85);
    background: radial-gradient(circle, rgb(from var(--mdc-accent-ui, #7c6cff) r g b / .38), transparent 62%); }
  #mdc-bg .spark-dot { width: 7px; height: 7px; margin: -3px 0 0 -3px; border-radius: 50%; background: #fff;
    box-shadow: 0 0 10px var(--mdc-accent-ui, #7c6cff), 0 0 3px #fff; }
`;

// n stars spread over a w x h box, drawn as the box-shadows of 4 twinkling group elements
function starGroups(n: number, w: number, h: number, square = false) {
  const groups: HTMLElement[] = [];
  const per = Math.ceil(n / 4);
  for (let g = 0; g < 4; g++) {
    const shadows: string[] = [];
    for (let i = 0; i < per; i++) {
      const spread = square ? 0 : rnd(-0.3, 0.6).toFixed(1);
      shadows.push(`${Math.round(rnd(0, w))}px ${Math.round(rnd(0, h))}px 0 ${spread}px rgba(255,255,255,${rnd(0.6, 1).toFixed(2)})`);
    }
    groups.push(el(`star-group${square ? ' square' : ''}`, {
      boxShadow: shadows.join(','), '--d': `${rnd(1.8, 4.5).toFixed(1)}s`, '--delay': `${-rnd(0, 4).toFixed(1)}s`,
    }));
  }
  return groups;
}

// Many small animated DOM nodes are expensive (40 animated petals alone cost ~200 MB of renderer
// memory), so particles are drawn on one canvas at 30 fps instead.
function particleCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number, dt: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.className = 'particles';
  const ctx = canvas.getContext('2d')!;
  let w = 0, h = 0, raf = 0, last = 0, alive = true;
  const resize = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; };
  resize();
  addEventListener('resize', resize);
  const frame = (now: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden || now - last < 32) return;
    const dt = last ? Math.min(now - last, 100) / 1000 : 0;
    last = now;
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h, dt);
  };
  raf = requestAnimationFrame(frame);
  return {
    el: canvas,
    dispose() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', resize); },
  };
}

// sized for the whole screen so the stars still cover a window that gets maximized later
const screenW = () => Math.max(screen.width, innerWidth);
const screenH = () => Math.max(screen.height, innerHeight);

function stars(n: number, maxTop = 70) {
  return el('stars', {}, starGroups(n, screenW(), screenH() * maxTop / 100));
}

// ======================= Liquid Glass =======================
SCENES.liquid = {
  title: 'Жидкое стекло',
  build() {
    const colors = ['#3d7bff', '#a24dff', '#19d3c5', '#ff5fa2', '#ffb23d'];
    const par = el('par');
    colors.forEach((c, i) => {
      const size = rnd(520, 820);
      par.append(el('blob', {
        width: `${size}px`, height: `${size}px`, left: `${[8, 55, 25, 70, 40][i]}%`, top: `${[10, 5, 55, 50, 30][i]}%`,
        marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
        background: `radial-gradient(circle at 50% 50%, ${c} 0%, ${c}99 25%, transparent 68%)`,
        '--d': `${rnd(9, 15)}s`,
        '--x1': `${rnd(-24, 24)}vw`, '--y1': `${rnd(-18, 18)}vh`, '--s1': rnd(.8, 1.35).toFixed(2),
        '--x2': `${rnd(-24, 24)}vw`, '--y2': `${rnd(-18, 18)}vh`, '--s2': rnd(.8, 1.35).toFixed(2),
        animationDelay: `${-rnd(0, 12)}s`,
      }));
    });
    const root = el('scene liquid', {}, [par, el('sheen')]);
    return {
      el: root,
      // a coloured "ink drop" spreads from the click
      click(x, y) {
        burst(root, 'fx drop', x, y, [{ transform: 'scale(.1)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }],
          { duration: 1600 }, { '--c': colors[Math.floor(rnd(0, colors.length))] });
      },
    };
  },
};

// ======================= Sakura =======================
SCENES.sakura = {
  title: 'Сакура',
  build() {
    const hills = document.createElement('div');
    hills.className = 'hills';
    hills.innerHTML = `<svg viewBox="0 0 1200 300" preserveAspectRatio="none" width="100%" height="100%">
      <path d="M0 170 C 150 110 300 150 420 120 S 700 60 860 110 S 1100 150 1200 120 V300 H0Z" fill="#7a3a6c" opacity=".55"/>
      <path d="M0 220 C 180 170 330 210 520 180 S 860 140 1000 190 S 1150 210 1200 200 V300 H0Z" fill="#4a2148" opacity=".8"/>
      <path d="M0 260 C 200 235 420 265 640 245 S 1000 230 1200 255 V300 H0Z" fill="#2a1232"/></svg>`;
    type Petal = { x: number; y: number; vy: number; vx: number; sway: number; swaySpeed: number; rot: number; rotSpeed: number; flip: number; flipSpeed: number; size: number };
    const spawn = (anywhere: boolean): Petal => ({
      x: rnd(-0.05, 1.0) * innerWidth, y: anywhere ? rnd(-0.1, 1) * innerHeight : rnd(-60, -20),
      vy: rnd(45, 95), vx: rnd(-8, 22), sway: rnd(0, Math.PI * 2), swaySpeed: rnd(1.2, 2.6),
      rot: rnd(0, Math.PI * 2), rotSpeed: rnd(-1.4, 1.4), flip: rnd(0, Math.PI * 2), flipSpeed: rnd(2, 4.5), size: rnd(13, 24),
    });
    const petals: Petal[] = Array.from({ length: 40 }, () => spawn(true));
    // the petal is drawn once into a sprite; per-frame gradients and paths were the expensive part
    const SPRITE = 48;
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = SPRITE;
    {
      const c = sprite.getContext('2d')!;
      const s = SPRITE / 2 - 2;
      c.translate(SPRITE / 2, SPRITE / 2);
      const g = c.createLinearGradient(-s, -s, s, s);
      g.addColorStop(0, '#ffe3ee');
      g.addColorStop(1, '#ff9cbf');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-s, 0);
      c.quadraticCurveTo(-s * 0.2, -s * 0.95, s, 0);
      c.quadraticCurveTo(s * 0.2, s * 0.95, -s, 0);
      c.fill();
    }
    const fall = particleCanvas((ctx, w, h, dt) => {
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.y += p.vy * dt;
        p.sway += p.swaySpeed * dt;
        p.x += (p.vx + Math.sin(p.sway) * 30) * dt;
        p.rot += p.rotSpeed * dt;
        p.flip += p.flipSpeed * dt;
        if (p.y > h + 30 || p.x < -60 || p.x > w + 60) { petals[i] = spawn(false); continue; }
        const c = Math.cos(p.rot), sn = Math.sin(p.rot);
        const flip = Math.max(0.15, Math.abs(Math.cos(p.flip))); // 3D-ish flutter
        const k = p.size / SPRITE;
        ctx.setTransform(c * k, sn * k, -sn * k * flip, c * k * flip, p.x, p.y);
        ctx.drawImage(sprite, -SPRITE / 2, -SPRITE / 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); // particleCanvas clears with the identity transform
    });
    const root = el('scene sakura', {}, [el('par', {}, [el('moon'), hills]), fall.el]);
    return {
      el: root,
      dispose: fall.dispose,
      // petals burst out of the click and drift down
      click(x, y) {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + rnd(-.3, .3);
          const d = rnd(90, 220);
          burst(root, 'fx petal', x, y, [
            { transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 1 },
            { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) rotate(${rnd(90, 300)}deg) scale(1)`, opacity: 1, offset: .45 },
            { transform: `translate(${Math.cos(a) * d * 1.2}px, ${Math.sin(a) * d + 260}px) rotate(${rnd(300, 560)}deg) scale(.9)`, opacity: 0 },
          ], { duration: rnd(1600, 2400), easing: 'cubic-bezier(.15,.7,.3,1)' }, { '--w': `${rnd(12, 20)}px` });
        }
      },
    };
  },
};

// ======================= Aurora =======================
SCENES.aurora = {
  title: 'Северное сияние',
  build() {
    const band = (top: string, c1: string, c2: string, d: number) => el('band', {
      top, '--d': `${d}s`, animationDelay: `${-rnd(0, d)}s`,
      background: `radial-gradient(60% 50% at 50% 50%, ${c1} 0%, ${c2} 40%, transparent 72%)`,
    });
    const mountains = document.createElement('div');
    mountains.className = 'mountains';
    mountains.innerHTML = `<svg viewBox="0 0 1200 300" preserveAspectRatio="none" width="100%" height="100%">
      <path d="M0 210 L120 150 L210 190 L330 90 L450 180 L560 120 L660 170 L780 70 L900 160 L1010 110 L1100 170 L1200 140 V300 H0Z" fill="#0b2230" opacity=".85"/>
      <path d="M0 250 L150 200 L260 235 L400 170 L520 230 L680 190 L820 240 L960 200 L1080 235 L1200 210 V300 H0Z" fill="#06141c"/></svg>`;
    const root = el('scene aurora', {}, [stars(130, 60), el('par', {}, [
      band('6%', 'rgba(64,255,190,.6)', 'rgba(40,200,170,.25)', 8),
      band('16%', 'rgba(120,120,255,.5)', 'rgba(150,70,255,.22)', 11),
      band('0%', 'rgba(80,255,140,.4)', 'rgba(30,160,200,.15)', 14),
      band('24%', 'rgba(255,90,200,.28)', 'rgba(120,60,255,.12)', 17),
    ]), mountains, el('reflect')]);
    return {
      el: root,
      // a pillar of light flares up where you click
      click(x) {
        burst(root, 'fx pillar', x, 0, [
          { transform: 'scaleX(.2) scaleY(.6)', opacity: 0 }, { transform: 'scaleX(1) scaleY(1)', opacity: 1, offset: .3 },
          { transform: 'scaleX(1.6) scaleY(1.05)', opacity: 0 },
        ], { duration: 1500 });
      },
    };
  },
};

// ======================= Midnight =======================
SCENES.midnight = {
  title: 'Полночь',
  build() {
    // stars on a canvas, slowly turning around the window centre (a rotating DOM layer this size
    // cost ~300 MB of GPU memory)
    const R = Math.hypot(screenW(), screenH()) / 2;
    const sky = Array.from({ length: 420 }, () => ({
      r: Math.sqrt(Math.random()) * R, a: rnd(0, Math.PI * 2), s: rnd(1.4, 3), ph: rnd(0, 6.3), sp: rnd(1.2, 3.2),
    }));
    let turn = 0, t = 0;
    const skyCanvas = particleCanvas((ctx, w, h, dt) => {
      turn += (Math.PI * 2 / 420) * dt;
      t += dt;
      const cx = w / 2, cy = h / 2;
      ctx.fillStyle = '#fff';
      for (const st of sky) {
        const x = cx + Math.cos(st.a + turn) * st.r, y = cy + Math.sin(st.a + turn) * st.r;
        if (x < -2 || y < -2 || x > w + 2 || y > h + 2) continue;
        ctx.globalAlpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(st.ph + t * st.sp));
        ctx.beginPath();
        ctx.arc(x, y, st.s / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const nebula = (l: string, t: string, size: number, c: string, d: number) => el('nebula', {
      left: l, top: t, width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
      background: `radial-gradient(circle, ${c} 0%, transparent 65%)`, '--d': `${d}s`, animationDelay: `${-rnd(0, d)}s`,
    });
    const shooters = [0, 1, 2, 3].map((i) => el('shoot', {
      left: `${rnd(30, 95)}%`, top: `${rnd(2, 40)}%`, '--a': `${rnd(140, 165)}deg`, '--d': `${rnd(7, 13)}s`, '--delay': `${i * 2.7 + rnd(0, 2)}s`,
    }));
    const root = el('scene midnight', {}, [
      el('par', {}, [nebula('25%', '35%', 760, 'rgba(90,70,220,.45)', 18), nebula('75%', '25%', 640, 'rgba(40,120,255,.35)', 22),
        nebula('60%', '75%', 700, 'rgba(200,60,180,.25)', 26)]),
      skyCanvas.el, ...shooters,
    ]);
    return {
      el: root,
      dispose: skyCanvas.dispose,
      // a shooting star flies out of the click
      click(x, y) {
        const ang = rnd(140, 170);
        burst(root, 'fx shoot-once', x, y, [
          { transform: `rotate(${ang}deg) translateX(0) scaleX(.3)`, opacity: 1 },
          { transform: `rotate(${ang}deg) translateX(620px) scaleX(1)`, opacity: 0 },
        ], { duration: 900, easing: 'cubic-bezier(.3,0,.8,1)' });
      },
    };
  },
};

// ======================= Neon =======================
SCENES.neon = {
  title: 'Неон',
  build() {
    const sparks = Array.from({ length: 22 }, () => el('spark', {
      left: `${rnd(5, 95)}%`, '--d': `${rnd(5, 11)}s`, '--delay': `${-rnd(0, 11)}s`, '--dx': `${rnd(-60, 60)}px`,
    }));
    const root = el('scene neon', {}, [stars(70, 50), el('halo'), el('sun'), el('haze'),
      el('floor', {}, [el('grid', {}, [el('grid-move')])]), ...sparks]);
    return {
      el: root,
      // a neon ring pulses out of the click
      click(x, y) {
        burst(root, 'fx ring', x, y, [{ transform: 'scale(.1)', opacity: 1 }, { transform: 'scale(1.8)', opacity: 0 }], { duration: 900 });
      },
    };
  },
};

// ======================= 8-bit =======================
SCENES.pixel = {
  title: '8-бит',
  build() {
    const starsBox = el('stars', {}, starGroups(90, screenW(), screenH() * 0.55, true));
    // stepped silhouettes, drawn twice side by side so the layer can loop seamlessly
    const steps = (seed: number, base: number, amp: number, step: number) => {
      let d = `M0 300 V${base}`;
      for (let x = 0, i = 0; x <= 1200; x += step, i++) {
        const h = base - Math.round(Math.abs(Math.sin(i * 0.7 + seed) * amp + Math.sin(i * 0.23 + seed * 2) * amp * .6) / 8) * 8;
        d += ` H${x} V${h}`;
      }
      return `${d} H1200 V300 Z`;
    };
    const layer = (bottom: string, height: string, d: number, path: string, fill: string) => {
      const svg = `<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path d="${path}" fill="${fill}"/></svg>`;
      const l = el('layer', { bottom, height, '--d': `${d}s` });
      l.innerHTML = svg + svg;
      return l;
    };
    const cloud = (y: string, d: number) => {
      const l = el('layer', { top: y, height: '60px', '--d': `${d}s`, opacity: '.55' });
      const c = `<svg viewBox="0 0 1200 60" preserveAspectRatio="none"><path fill="#cfc6ff" d="M100 40 H140 V32 H156 V24 H196 V32 H212 V40 H252 V48 H100Z M640 30 H672 V22 H704 V14 H736 V22 H760 V30 H792 V38 H640Z"/></svg>`;
      l.innerHTML = c + c;
      return l;
    };
    const root = el('scene pixel', {}, [starsBox, el('pmoon'), cloud('18%', 90), cloud('30%', 60),
      layer('0', '42%', 70, steps(1, 200, 110, 48), '#2a2060'),
      layer('0', '30%', 40, steps(4, 220, 70, 32), '#1a1440'),
      layer('0', '16%', 22, steps(7, 240, 40, 24), '#0e0b26')]);
    const colors = ['#ffd23f', '#ff5f7e', '#5fd3ff', '#9dff6b'];
    return {
      el: root,
      // pixel explosion
      click(x, y) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const d = rnd(50, 120);
          burst(root, 'fx pbit', x, y, [
            { transform: 'translate(0,0)', opacity: 1 },
            { transform: `translate(${Math.round(Math.cos(a) * d / 8) * 8}px, ${Math.round(Math.sin(a) * d / 8) * 8}px)`, opacity: 0 },
          ], { duration: 700, easing: 'steps(6)' }, { background: colors[i % colors.length] });
        }
      },
    };
  },
};

// ======================= Slipstream (maloja.codes corner lines) =======================
SCENES.slipstream = {
  title: 'Slipstream',
  build() {
    const root = el('scene slipstream');
    const canvas = document.createElement('canvas');
    root.appendChild(canvas);
    // half resolution, upscaled and softened by a CSS filter on the GPU (the site blurs a second
    // canvas every frame instead, which costs far more memory and CPU)
    const ctx = canvas.getContext('2d')!;
    const SCALE = 0.5;
    let W = 0, H = 0;
    const resize = () => {
      W = innerWidth; H = innerHeight;
      canvas.width = Math.ceil(W * SCALE);
      canvas.height = Math.ceil(H * SCALE);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const mood = { f1: 4.0, f2: 8.0, a1: 1.55, a2: 14, sp: 1.4, ph: 0.40 };
    const mouse = { x: W / 2, y: H / 2, tx: W / 2, ty: H / 2, v: 0 };
    const waves: { x: number; y: number; t0: number; p: number }[] = [];
    let lastInput = performance.now();
    const onMove = (e: PointerEvent) => { mouse.tx = e.clientX; mouse.ty = e.clientY; lastInput = performance.now(); };
    addEventListener('pointermove', onMove, { passive: true, capture: true });

    const LINES = 18, SEG = 36; // the site uses 56 segments; 36 looks the same with quadratic smoothing
    const pts = new Float32Array((SEG + 1) * 2);
    const corners = () => [
      { cx: 0, cy: 0, a0: 0, a1: Math.PI * 0.5, rot: 1 },
      { cx: W, cy: 0, a0: Math.PI * 0.5, a1: Math.PI, rot: -1 },
      { cx: W, cy: H, a0: Math.PI, a1: Math.PI * 1.5, rot: 1 },
      { cx: 0, cy: H, a0: Math.PI * 1.5, a1: Math.PI * 2, rot: -1 },
    ];
    const TRIG = corners().map((c) => {
      const cs = new Float32Array(SEG + 1), sn = new Float32Array(SEG + 1);
      for (let s = 0; s <= SEG; s++) { const ang = c.a0 + (s / SEG) * (c.a1 - c.a0); cs[s] = Math.cos(ang); sn[s] = Math.sin(ang); }
      return { c: cs, s: sn };
    });

    const introStart = performance.now();
    let time = 0, last = performance.now(), lastDraw = -Infinity, raf = 0, alive = true;
    const IDLE = 1000 / 30;

    const frame = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const idle = now - lastInput > 5000 && !waves.length;
      if (document.hidden || (idle && now - lastDraw < IDLE - 2)) return;
      lastDraw = now;
      const dt = Math.min(now - last, 64); last = now;
      const k60 = dt / 16.67;
      ctx.clearRect(0, 0, W, H);
      const pmx = mouse.x, pmy = mouse.y;
      mouse.x += (mouse.tx - mouse.x) * Math.min(1, 0.16 * k60);
      mouse.y += (mouse.ty - mouse.y) * Math.min(1, 0.16 * k60);
      mouse.v = lerp(mouse.v, Math.hypot(mouse.x - pmx, mouse.y - pmy) / Math.max(k60, 0.5), 0.06);
      time += 0.007 * k60;
      const intro = clamp((now - introStart) / 2200, 0, 1);
      const cx = W / 2, cy = H / 2;
      const rx = Math.min(380, W * 0.34), ry = Math.min(260, H * 0.3);
      const boost = 1 + Math.min(mouse.v / 40, 0.5);
      for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].t0 > 1800) waves.splice(i, 1);

      corners().forEach((c, ci) => {
        for (let k = 0; k < LINES; k++) {
          const lp = easeOut(clamp(intro * 1.7 - (k / LINES) * 0.6 - ci * 0.06, 0, 1));
          const maxS = Math.floor(lp * SEG);
          if (maxS < 2) continue;
          ctx.strokeStyle = `rgba(255,255,255,${k % 3 === 0 ? 0.92 : k % 2 === 0 ? 0.82 : 0.65})`;
          ctx.lineWidth = k % 4 === 0 ? 2.4 : k % 2 === 0 ? 1.8 : 1.3;
          const baseR = 50 + k * 26;
          let n = 0;
          for (let s = 0; s <= maxS; s++) {
            const prog = s / SEG;
            const wave = Math.sin(prog * mood.f1 + time * mood.sp * c.rot + k * mood.ph) * (mood.a1 * (14 + k * 0.8))
              + Math.cos(prog * mood.f2 - time * 0.8 + ci) * mood.a2;
            const r = baseR + wave;
            let px = c.cx + TRIG[ci].c[s] * r;
            let py = c.cy + TRIG[ci].s[s] * r;
            // cursor swirl
            const dxM = px - mouse.x, dyM = py - mouse.y;
            const dM = Math.hypot(dxM, dyM) || 1;
            if (dM < 300) {
              const t = 1 - dM / 300, f = t * t * (3 - 2 * t) * boost;
              px += (-dyM / dM * 12 + dxM / dM * 26) * f;
              py += (dxM / dM * 12 + dyM / dM * 26) * f;
            }
            // click shockwaves
            for (const wv of waves) {
              const age = (now - wv.t0) / 1000;
              const dxW = px - wv.x, dyW = py - wv.y;
              const dW = Math.hypot(dxW, dyW) || 1;
              const diff = dW - age * 640;
              if (diff > -230 && diff < 230) {
                const life = 1 - age / 1.8;
                const fall = Math.exp(-(diff * diff) / (2 * 72 * 72)) * life * Math.sqrt(life) * wv.p;
                const disp = Math.sin(diff * 0.034) * 60 * fall + 30 * fall;
                px += dxW / dW * disp; py += dyW / dW * disp;
              }
            }
            // keep the middle clear
            const nx = (px - cx) / rx, ny = (py - cy) / ry, cd = nx * nx + ny * ny;
            if (cd < 1) {
              const rt = 1 - Math.sqrt(cd), rep = rt * rt * (3 - 2 * rt), pa = Math.atan2(py - cy, px - cx);
              px += Math.cos(pa) * rep * 120; py += Math.sin(pa) * rep * 120;
            }
            pts[n++] = px; pts[n++] = py;
          }
          const count = n / 2;
          ctx.beginPath();
          ctx.moveTo(pts[0], pts[1]);
          for (let p = 1; p < count - 1; p++) {
            const x1 = pts[p * 2], y1 = pts[p * 2 + 1], x2 = pts[p * 2 + 2], y2 = pts[p * 2 + 3];
            ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
          }
          ctx.lineTo(pts[(count - 1) * 2], pts[(count - 1) * 2 + 1]);
          ctx.stroke();
        }
      });
    };
    raf = requestAnimationFrame(frame);

    return {
      el: root,
      click(x, y) {
        waves.push({ x, y, t0: performance.now(), p: 1.2 });
        if (waves.length > 6) waves.shift();
        lastInput = performance.now();
      },
      dispose() {
        alive = false;
        cancelAnimationFrame(raf);
        removeEventListener('resize', resize);
        removeEventListener('pointermove', onMove, true);
      },
    };
  },
};
