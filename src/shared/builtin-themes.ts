// Themes shipped with Slipcord. They can't be deleted; "Save" on one of them makes a copy.
import { DEFAULT_THEME, Theme } from './types';
import { S } from './selectors';

const glassEdge = 'inset 0 1px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(255,255,255,.10)';

const LIQUID_CSS = `/* Liquid Glass: bright glass edges and floating pills, like iOS */
${S.panelGlass} { box-shadow: ${glassEdge} !important; }
${S.chatInputBox} { background: rgb(var(--mdc-glass-rgb) / .88) !important; border-radius: 24px !important;
  backdrop-filter: blur(28px) saturate(1.7); box-shadow: ${glassEdge}, 0 12px 34px rgba(0,0,0,.28) !important; }
${S.menu}, ${S.popoutDialog} { border-radius: 18px !important; box-shadow: ${glassEdge}, 0 22px 54px rgba(0,0,0,.38) !important; }
`;

const SAKURA_CSS = `/* Sakura: soft pink highlights */
${S.panelGlass} { box-shadow: inset 0 1px 0 rgba(255,205,225,.18) !important; }
${S.chatInputBox} { background: rgb(var(--mdc-glass-rgb) / .9) !important; border-radius: 20px !important;
  box-shadow: inset 0 0 0 1px rgba(255,180,210,.18) !important; }
html { --background-message-hover: rgba(255,150,190,.07) !important; }
`;

const NEON_CSS = `/* Neon: glowing headers and accents */
h1, h2, h3 { text-shadow: 0 0 12px rgb(from var(--mdc-accent-ui) r g b / .55); }
${S.chatInputBox} { box-shadow: 0 0 0 1px rgba(255,62,242,.35), 0 0 22px rgba(255,62,242,.18) !important; }
`;

const PIXEL_CSS = `/* 8-bit: square corners everywhere */
#app-mount * { border-radius: 0 !important; }
${S.chatInputBox} { box-shadow: 0 0 0 2px rgb(from var(--mdc-accent-ui) r g b / .6) !important; }
`;

const base = (over: Partial<Theme> & { id: string; name: string }): Theme => ({
  ...structuredClone(DEFAULT_THEME),
  ...over,
});

// Slipstream / maloja.codes look: black, white corner lines, white accent with dark text on it
const SLIPSTREAM_CSS = `/* Slipstream: monochrome, white accent */
${S.panelGlass} { box-shadow: inset 0 0 0 1px rgba(255,255,255,.06) !important; }
${S.chatInputBox} { border-radius: 16px !important; box-shadow: inset 0 0 0 1px rgba(255,255,255,.1) !important; }
/* white accent needs dark text on top of it */
html, [class*="theme-"] { --control-primary-text-default: #0b0c10 !important; --control-primary-text-hover: #0b0c10 !important;
  --control-primary-text-active: #0b0c10 !important; --badge-primary-text: #0b0c10 !important; }
[class*="addFriend_"] { color: #0b0c10 !important; }
`;

export const BUILTIN_THEMES: Theme[] = [
  base({
    id: 'builtin-slipstream', name: 'Slipstream',
    background: { type: 'scene', asset: 'slipstream', dim: 0, blur: 0, scale: 100 },
    // see-through enough for the corner lines to show behind the side panels
    glass: { opacity: 34, blur: 3, tint: '#060607' },
    colors: { accent: '#f5f6f8', text: '', radius: 14, fontFamily: '', fontAsset: '', fontPreset: 'inter' },
    customCss: SLIPSTREAM_CSS,
  }),
  base({
    id: 'builtin-liquid', name: 'Liquid Glass',
    background: { type: 'scene', asset: 'liquid', dim: 8, blur: 0, scale: 100 },
    glass: { opacity: 22, blur: 30, tint: '#141a2e' },
    colors: { accent: '#4da3ff', text: '', radius: 14, fontFamily: '', fontAsset: '', fontPreset: 'inter' },
    customCss: LIQUID_CSS,
  }),
  base({
    id: 'builtin-sakura', name: 'Сакура',
    background: { type: 'scene', asset: 'sakura', dim: 8, blur: 0, scale: 100 },
    // little blur, otherwise the petals behind the panels turn into pink smudges
    glass: { opacity: 30, blur: 2, tint: '#2a1426' },
    colors: { accent: '#ff8fb8', text: '#fff1f6', radius: 14, fontFamily: '', fontAsset: '', fontPreset: 'nunito' },
    customCss: SAKURA_CSS,
  }),
  base({
    id: 'builtin-aurora', name: 'Северное сияние',
    background: { type: 'scene', asset: 'aurora', dim: 10, blur: 0, scale: 100 },
    glass: { opacity: 38, blur: 20, tint: '#08141f' },
    colors: { accent: '#3ee6b4', text: '', radius: 12, fontFamily: '', fontAsset: '', fontPreset: 'manrope' },
  }),
  base({
    id: 'builtin-midnight', name: 'Полночь',
    background: { type: 'scene', asset: 'midnight', dim: 5, blur: 0, scale: 100 },
    glass: { opacity: 38, blur: 3, tint: '#0a0f24' }, // low blur so the stars stay visible behind the panels
    colors: { accent: '#7aa2ff', text: '', radius: 10, fontFamily: '', fontAsset: '', fontPreset: 'inter' },
  }),
  base({
    id: 'builtin-neon', name: 'Неон',
    background: { type: 'scene', asset: 'neon', dim: 12, blur: 0, scale: 100 },
    glass: { opacity: 45, blur: 14, tint: '#160a24' },
    colors: { accent: '#ff3df2', text: '', radius: 8, fontFamily: '', fontAsset: '', fontPreset: 'rubik' },
    customCss: NEON_CSS,
  }),
  base({
    id: 'builtin-pixel', name: '8-бит',
    background: { type: 'scene', asset: 'pixel', dim: 5, blur: 0, scale: 100 },
    glass: { opacity: 45, blur: 0, tint: '#0d0b22' },
    colors: { accent: '#ffd23f', text: '', radius: 0, fontFamily: '', fontAsset: '', fontPreset: 'press-start' },
    customCss: PIXEL_CSS,
  }),
];

export const isBuiltin = (id: string) => id === DEFAULT_THEME.id || id.startsWith('builtin-');
