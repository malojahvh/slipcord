export type BgType = 'none' | 'image' | 'video' | 'scene';

export interface Theme {
  id: string;
  name: string;
  background: {
    type: BgType;
    asset: string;      // file in assets/, or scene id for 'scene'
    dim: number;        // 0..90 %
    blur: number;       // 0..40 px
    scale: number;      // 100..200 %
  };
  glass: {
    opacity: number;    // 0..100 %
    blur: number;       // 0..40 px
    tint: string;       // '#rrggbb', '' = neutral dark
  };
  colors: {
    accent: string;     // '#rrggbb', '' = Discord's
    text: string;
    radius: number;     // 0..24 px
    fontFamily: string;
    fontAsset: string;  // uploaded .ttf/.otf/.woff2
    fontPreset: string; // id from fonts.json
  };
  customCss: string;
}

export interface ModuleFlags {
  background: boolean;
  glass: boolean;
  colors: boolean;
  animations: boolean;
  logger: boolean;
  customCss: boolean;
}

export interface Settings {
  modules: ModuleFlags;
  theme: Theme;
  activeThemeId: string;
  reduceMotion: boolean;
  fx: {
    scrollReveal: boolean;
    sendFx: boolean;
    ripple: boolean;
    parallax: boolean;
    perf: boolean;      // no panel blur, no cascades
  };
  logger: {
    ignoreSelf: boolean;
    excludedGuilds: string[];
    excludedChannels: string[];
  };
  app: {
    closeToTray: boolean;
    autostart: boolean;
    startMinimized: boolean;
  };
}

export const DEFAULT_THEME: Theme = {
  id: 'default',
  name: 'Стандартная',
  background: { type: 'none', asset: '', dim: 40, blur: 0, scale: 100 },
  glass: { opacity: 55, blur: 16, tint: '' },
  colors: { accent: '', text: '', radius: 8, fontFamily: '', fontAsset: '', fontPreset: '' },
  customCss: '',
};

export const DEFAULT_SETTINGS: Settings = {
  modules: { background: true, glass: true, colors: true, animations: true, logger: true, customCss: true },
  theme: DEFAULT_THEME,
  activeThemeId: 'default',
  reduceMotion: false,
  fx: { scrollReveal: true, sendFx: true, ripple: true, parallax: true, perf: false },
  logger: { ignoreSelf: false, excludedGuilds: [], excludedChannels: [] },
  app: { closeToTray: true, autostart: false, startMinimized: false },
};

// fills in fields that older settings files don't have yet
export function mergeDefaults<T>(def: T, val: unknown): T {
  if (Array.isArray(def)) return (Array.isArray(val) ? val : def) as T;
  if (def && typeof def === 'object') {
    const out: Record<string, unknown> = {};
    const v = (val && typeof val === 'object' ? val : {}) as Record<string, unknown>;
    for (const k of Object.keys(def as object)) out[k] = mergeDefaults((def as Record<string, unknown>)[k], v[k]);
    return out as T;
  }
  return (typeof val === typeof def ? val : def) as T;
}

export interface ThemeListItem { id: string; name: string; builtin?: boolean; }

export interface StartupInfo {
  version: string;
  isMaximized: boolean;
  dev: boolean;
}

export const ASSET_SCHEME = 'mdc-asset';
export const assetUrl = (name: string) => `${ASSET_SCHEME}://a/${encodeURIComponent(name)}`;
export const builtinUrl = (path: string) => `${ASSET_SCHEME}://builtin/${path.split('/').map(encodeURIComponent).join('/')}`;
