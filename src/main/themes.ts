// theme export/import: .zip (theme.json + assets/*), .json and BetterDiscord .theme.css
import { BrowserWindow, dialog, net } from 'electron';
import AdmZip from 'adm-zip';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { DEFAULT_THEME, mergeDefaults, Theme } from '../shared/types';
import { assetPath } from './assets';
import { assetsDir, saveTheme } from './store';
import { log } from './log';

const SAFE_ASSET = /^[a-zA-Z0-9_.-]{1,80}$/;

export async function exportTheme(win: BrowserWindow, theme: Theme): Promise<string | null> {
  const r = await dialog.showSaveDialog(win, {
    defaultPath: `${theme.name.replace(/[\\/:*?"<>|]/g, '_') || 'theme'}.zip`,
    filters: [{ name: 'Тема (zip)', extensions: ['zip'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const zip = new AdmZip();
  zip.addFile('theme.json', Buffer.from(JSON.stringify(theme, null, 2), 'utf8'));
  for (const a of [theme.background.asset, theme.colors.fontAsset]) {
    if (a && existsSync(assetPath(a))) zip.addLocalFile(assetPath(a), 'assets');
  }
  zip.writeZip(r.filePath);
  log.info('themes', `экспорт: ${r.filePath}`);
  return r.filePath;
}

export async function importThemeDialog(win: BrowserWindow): Promise<Theme | null> {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Темы', extensions: ['zip', 'json', 'css'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return importThemeFile(r.filePaths[0]);
}

export async function importThemeFile(file: string): Promise<Theme> {
  const ext = extname(file).toLowerCase();
  let theme: Theme;
  if (ext === '.zip') {
    const zip = new AdmZip(file);
    const entry = zip.getEntry('theme.json');
    if (!entry) throw new Error('В архиве нет theme.json');
    theme = mergeDefaults(DEFAULT_THEME, JSON.parse(entry.getData().toString('utf8')));
    for (const e of zip.getEntries()) {
      const name = basename(e.entryName);
      if (!e.isDirectory && e.entryName.startsWith('assets/') && SAFE_ASSET.test(name)) {
        writeFileSync(join(assetsDir(), name), e.getData());
      }
    }
  } else if (ext === '.json') {
    theme = mergeDefaults(DEFAULT_THEME, JSON.parse(readFileSync(file, 'utf8')));
  } else {
    theme = await importBdTheme(readFileSync(file, 'utf8'), basename(file));
  }
  // drop references to files that are not there
  if (theme.background.asset && (!SAFE_ASSET.test(theme.background.asset) || !existsSync(assetPath(theme.background.asset)))) {
    theme.background = { ...theme.background, type: 'none', asset: '' };
  }
  if (theme.colors.fontAsset && (!SAFE_ASSET.test(theme.colors.fontAsset) || !existsSync(assetPath(theme.colors.fontAsset)))) {
    theme.colors = { ...theme.colors, fontAsset: '' };
  }
  theme.id = ''; // always a new theme, never overwrite
  const saved = saveTheme(theme);
  log.info('themes', `импорт: ${file} -> ${saved.id}`);
  return saved;
}

// BD themes often @import their real CSS from github.io. We inline it (3 levels deep) so the theme
// works offline and does not depend on the page CSP.
async function importBdTheme(css: string, fileName: string): Promise<Theme> {
  const name = /@name\s+([^\n*]+)/.exec(css)?.[1]?.trim() || fileName.replace(/\.theme\.css$|\.css$/i, '');
  const inlined = await inlineImports(css, 0);
  return { ...structuredClone(DEFAULT_THEME), name: `${name} (BD)`, customCss: inlined };
}

async function inlineImports(css: string, depth: number): Promise<string> {
  if (depth > 3) return css;
  const re = /@import\s+(?:url\()?\s*["']?(https:\/\/[^"')\s;]+)["']?\s*\)?\s*;?/gi;
  const parts: string[] = [];
  let last = 0;
  for (const m of css.matchAll(re)) {
    parts.push(css.slice(last, m.index));
    last = m.index! + m[0].length;
    try {
      const res = await net.fetch(m[1]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // relative url(...) would resolve against discord.com after inlining
      const sub = (await res.text()).replace(/url\(\s*(["']?)(?!data:|https?:|#)([^"')]+)\1\s*\)/gi,
        (_all, q: string, rel: string) => `url(${q}${new URL(rel, m[1]).href}${q})`);
      parts.push(`/* ↓ ${m[1]} */\n${await inlineImports(sub, depth + 1)}\n/* ↑ ${m[1]} */\n`);
    } catch (e) {
      log.warn('themes', `не скачал ${m[1]}: ${String(e)}`);
      parts.push(m[0]); // keep it as is
    }
  }
  parts.push(css.slice(last));
  return parts.join('');
}
