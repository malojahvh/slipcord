import { app } from 'electron';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, DEFAULT_THEME, mergeDefaults, Settings, Theme, ThemeListItem } from '../shared/types';
import { log } from './log';
import { BUILTIN_THEMES, isBuiltin } from '../shared/builtin-themes';

export const userDir = () => app.getPath('userData');
export const assetsDir = () => ensure(join(userDir(), 'assets'));
export const themesDir = () => ensure(join(userDir(), 'themes'));

function ensure(p: string) { mkdirSync(p, { recursive: true }); return p; }

function readJson(path: string): unknown {
  // ﻿ some Windows editors add a BOM
  try { return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, '')); } catch { return undefined; }
}

// write to a temp file first so a crash never leaves half a JSON
export function writeJsonAtomic(path: string, data: unknown) {
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  renameSync(tmp, path);
}

let settings: Settings | null = null;
const settingsPath = () => join(userDir(), 'settings.json');

export function getSettings(): Settings {
  if (!settings) {
    const raw = readJson(settingsPath());
    if (raw === undefined && existsSync(settingsPath())) log.warn('store', 'settings.json повреждён, беру настройки по умолчанию');
    settings = mergeDefaults(DEFAULT_SETTINGS, raw);
    // built-in themes get fixes with updates: refresh the scene and CSS of the active one,
    // the user's own tweaks (colors, sliders) stay as they are
    const b = BUILTIN_THEMES.find((t) => t.id === settings!.activeThemeId);
    if (b) {
      settings.theme.customCss = b.customCss;
      if (b.background.type === 'scene') settings.theme.background = { ...settings.theme.background, type: 'scene', asset: b.background.asset };
    }
  }
  return settings;
}

let saveTimer: NodeJS.Timeout | null = null;
export function setSettings(next: Settings) {
  settings = mergeDefaults(DEFAULT_SETTINGS, next);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSettings, 300);
}
export function flushSettings() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (settings) {
    try { writeJsonAtomic(settingsPath(), settings); } catch (e) { log.error('store', e); }
  }
}

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'theme';

export function listThemes(): ThemeListItem[] {
  const out: ThemeListItem[] = [{ id: DEFAULT_THEME.id, name: DEFAULT_THEME.name, builtin: true },
    ...BUILTIN_THEMES.map((t) => ({ id: t.id, name: t.name, builtin: true }))];
  for (const f of readdirSync(themesDir())) {
    if (!f.endsWith('.json')) continue;
    const t = readJson(join(themesDir(), f)) as Theme | undefined;
    if (t && t.id && !isBuiltin(t.id)) out.push({ id: t.id, name: t.name || t.id });
  }
  return out;
}

export function loadTheme(id: string): Theme | null {
  if (id === DEFAULT_THEME.id) return structuredClone(DEFAULT_THEME);
  const b = BUILTIN_THEMES.find((t) => t.id === id);
  if (b) return structuredClone(b);
  const raw = readJson(join(themesDir(), safeId(id) + '.json'));
  return raw ? mergeDefaults(DEFAULT_THEME, raw) : null;
}

export function saveTheme(t: Theme): Theme {
  const theme = mergeDefaults(DEFAULT_THEME, t);
  if (!theme.id || isBuiltin(theme.id)) theme.id = 't' + Date.now().toString(36);
  theme.id = safeId(theme.id);
  writeJsonAtomic(join(themesDir(), theme.id + '.json'), theme);
  return theme;
}

export function deleteTheme(id: string) {
  if (isBuiltin(id)) return;
  const p = join(themesDir(), safeId(id) + '.json');
  if (existsSync(p)) unlinkSync(p);
}
