// Accent, text colour, radius and font via Discord's CSS variables. The brand variable names are
// collected from Discord's own stylesheets, there are many and they change.
import { assetUrl, builtinUrl, Settings } from '../../shared/types';
import { Module, setStyle } from '../core';
import FONTS_JSON from '../../shared/fonts.json';

export interface FontPreset { id: string; title: string; variable: boolean; files: Record<string, string>; }
export const FONTS = FONTS_JSON as FontPreset[];

const RANGES: Record<string, string> = {
  latin: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  cyrillic: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
};

// some fonts are much wider than gg sans, shrink them so Discord's layout still fits
const SIZE_ADJUST: Record<string, string> = { 'press-start': '68%', pixelify: '108%', unbounded: '90%' };

export function fontFaceCss(f: FontPreset): string {
  return Object.entries(f.files).map(([sub, file]) => `@font-face { font-family: "Slipcord ${f.id}"; font-style: normal;
    font-weight: ${f.variable ? '100 900' : '400'}; font-display: swap; size-adjust: ${SIZE_ADJUST[f.id] ?? '100%'};
    src: url("${builtinUrl(`fonts/${file}`)}") format("woff2");
    unicode-range: ${RANGES[sub] ?? 'U+0000-FFFF'}; }`).join('\n');
}

const BRAND_RE = /^--(brand-|background-brand|text-brand|button-filled-brand|control-brand|control-primary-background|control-primary-border|bg-brand|text-link|status-brand|redesign-button-primary)/;
const SKIP_RE = /gradient|hsl$|-hsl-|text$/;

let brandVars = new Set<string>(['--brand-500', '--brand-560', '--brand-600', '--background-brand', '--text-link', '--text-brand',
  '--control-primary-background-default', '--control-primary-background-hover', '--control-primary-background-active']);
let scanTimers: ReturnType<typeof setTimeout>[] = [];
let current: Settings | null = null;

function scanBrandVars() {
  const found = new Set(brandVars);
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    const walk = (rs: CSSRuleList) => {
      for (const r of Array.from(rs)) {
        if ('cssRules' in r && (r as CSSGroupingRule).cssRules) walk((r as CSSGroupingRule).cssRules);
        const st = (r as CSSStyleRule).style;
        if (!st) continue;
        for (let i = 0; i < st.length; i++) {
          const p = st[i];
          if (p.startsWith('--') && BRAND_RE.test(p) && !SKIP_RE.test(p)) found.add(p);
        }
      }
    };
    walk(rules);
  }
  if (found.size !== brandVars.size) { brandVars = found; if (current) render(current); }
}

function brandValue(name: string): string {
  const A = 'var(--mdc-accent)';
  const alpha = /-(\d{2})a$/.exec(name);
  if (alpha) return `rgb(from ${A} r g b / ${parseInt(alpha[1], 10) / 100})`;
  const shade = /-(\d{3})$/.exec(name);
  if (shade) {
    const n = parseInt(shade[1], 10);
    if (n === 500) return A;
    return n < 500
      ? `color-mix(in oklab, ${A}, white ${Math.round(((500 - n) / 500) * 85)}%)`
      : `color-mix(in oklab, ${A}, black ${Math.round(((n - 500) / 500) * 85)}%)`;
  }
  if (/hover/.test(name)) return `color-mix(in oklab, ${A}, black 10%)`;
  if (/active|pressed/.test(name)) return `color-mix(in oklab, ${A}, black 18%)`;
  if (/^--text|foreground|link/.test(name)) return `color-mix(in oklab, ${A}, white 30%)`;
  return A;
}

function render(s: Settings) {
  const c = s.theme.colors;
  const parts: string[] = [];
  const decl: string[] = [];

  if (/^#[0-9a-f]{6}$/i.test(c.accent)) {
    decl.push(`--mdc-accent: ${c.accent};`);
    for (const v of brandVars) decl.push(`${v}: ${brandValue(v)} !important;`);
  }
  if (/^#[0-9a-f]{6}$/i.test(c.text)) {
    const T = c.text;
    decl.push(
      `--text-default: ${T} !important;`, `--text-normal: ${T} !important;`, `--text-primary: ${T} !important;`,
      `--text-strong: color-mix(in oklab, ${T}, white 25%) !important;`, `--header-primary: color-mix(in oklab, ${T}, white 25%) !important;`,
      `--text-subtle: rgb(from ${T} r g b / .78) !important;`, `--text-secondary: rgb(from ${T} r g b / .78) !important;`,
      `--text-muted: rgb(from ${T} r g b / .62) !important;`, `--channels-default: rgb(from ${T} r g b / .7) !important;`,
    );
  }
  // the slider is the "sm" radius, the rest scale with it
  const r = c.radius;
  decl.push(
    `--radius-xs: ${Math.round(r / 2)}px !important;`, `--radius-sm: ${r}px !important;`, `--radius-md: ${Math.round(r * 1.5)}px !important;`,
    `--radius-lg: ${r * 2}px !important;`, `--radius-xl: ${r * 3}px !important;`, `--mdc-radius: ${r}px;`,
  );

  let family = c.fontFamily.trim().replace(/["';{}<>\\]/g, '');
  const preset = FONTS.find((f) => f.id === c.fontPreset);
  if (c.fontAsset) {
    parts.push(`@font-face { font-family: "MDC Custom Font"; src: url("${assetUrl(c.fontAsset)}"); font-display: swap; }`);
    family = 'MDC Custom Font';
  } else if (preset) {
    parts.push(fontFaceCss(preset));
    family = `Slipcord ${preset.id}`;
  }
  if (family) {
    const f = `"${family}"`;
    decl.push(
      `--font-primary: ${f}, "gg sans", "Noto Sans", sans-serif !important;`,
      `--font-display: ${f}, "gg sans", "Noto Sans", sans-serif !important;`,
      `--font-headline: ${f}, "gg sans", "Noto Sans", sans-serif !important;`,
    );
  }

  parts.push(`html, .theme-dark, .theme-light, .theme-darker, .theme-midnight, [class*="theme-"] { ${decl.join(' ')} }`);
  parts.push(`html { --mdc-accent-ui: ${/^#[0-9a-f]{6}$/i.test(c.accent) ? c.accent : '#7c6cff'}; }`);
  setStyle('colors', parts.join('\n'));
}

export const colorsModule: Module = {
  id: 'colors',
  name: 'Цвета и шрифт',
  enabled: (s) => s.modules.colors,
  start(s) {
    current = s;
    render(s);
    // Discord loads its CSS in chunks, so rescan a few times
    scanTimers = [1500, 6000, 20000].map((ms) => setTimeout(() => { try { scanBrandVars(); } catch { /* ignore */ } }, ms));
  },
  update(s) { current = s; render(s); },
  stop() {
    current = null;
    scanTimers.forEach(clearTimeout);
    setStyle('colors', null);
  },
};
