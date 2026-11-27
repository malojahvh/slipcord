// Glass: Discord's background variables become transparent and the big panels get a tinted,
// blurred layer instead.
import { Settings } from '../../shared/types';
import { S } from '../../shared/selectors';
import { Module, setStyle, setVars } from '../core';

const TRANSPARENT_VARS = [
  '--background-base-lowest', '--background-base-lower', '--background-base-low',
  '--chat-background', '--chat-background-default',
  '--background-primary', '--background-secondary', '--background-tertiary', // old names, just in case
  '--bg-base-primary', '--bg-base-secondary', '--bg-base-tertiary',
];
// inputs, cards, menus, dialogs: see-through but denser than the panels
const SURFACE_VARS = [
  '--background-surface-high', '--background-surface-higher', '--background-surface-highest',
  '--bg-surface-raised', '--bg-surface-overlay', '--background-secondary-alt', '--background-floating',
  '--modal-background', '--background-tertiary-alt',
];

function css(): string {
  const transparent = TRANSPARENT_VARS.map((v) => `${v}: transparent !important;`).join(' ');
  const surfaces = SURFACE_VARS.map((v) => `${v}: rgb(var(--mdc-glass-rgb) / var(--mdc-surface-a)) !important;`).join(' ');
  return `
  html { --mdc-glass-rgb: 17 18 22; background-color: #0e0f12; }
  html.theme-light { --mdc-glass-rgb: 246 247 250; background-color: #dfe1e6; }
  ${S.themeRoots} { ${transparent} ${surfaces} }

  /* main panels */
  ${S.panelGlass} {
    background: rgb(var(--mdc-glass-rgb) / var(--mdc-glass-a)) !important;
    backdrop-filter: var(--mdc-glass-filter);
  }
  ${S.discordTopBar} { background: transparent !important; }

  /* the message list runs ~16px under the input; keep the input above it and not see-through,
     otherwise images/GIFs of the last message show through or over it */
  ${S.chatForm} { position: relative; z-index: 3; }
  ${S.chatInputBox} { background-color: rgb(var(--mdc-glass-rgb) / max(.9, var(--mdc-surface-a))) !important;
    backdrop-filter: var(--mdc-glass-filter); }

  /* menus, popouts, dialogs: denser and blurred so text stays readable */
  ${S.menu}, ${S.popout}, ${S.modal} {
    backdrop-filter: var(--mdc-glass-filter);
  }
  `;
}

function vars(s: Settings) {
  const g = s.theme.glass;
  const a = g.opacity / 100;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(g.tint);
  setVars({
    // :root beats the plain html default in the glass stylesheet
    '--mdc-glass-rgb': m ? m.slice(1).map((x) => parseInt(x, 16)).join(' ') : null,
    '--mdc-glass-a': a.toFixed(3),
    '--mdc-surface-a': Math.min(1, Math.max(0.82, a + 0.3)).toFixed(3),
    // performance mode: blur under every panel is the most expensive part of the glass
    '--mdc-glass-filter': g.blur > 0 && !s.fx.perf ? `blur(${g.blur}px) saturate(1.25)` : 'none',
  });
}

export const glassModule: Module = {
  id: 'glass',
  name: 'Стеклянные панели',
  enabled: (s) => s.modules.glass,
  start(s) { setStyle('glass', css()); vars(s); },
  update(s) { vars(s); },
  stop() {
    setStyle('glass', null);
    setVars({ '--mdc-glass-a': null, '--mdc-surface-a': null, '--mdc-glass-filter': null, '--mdc-glass-rgb': null });
  },
};
