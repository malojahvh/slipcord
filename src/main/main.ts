import {
  app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, session, shell, Tray,
} from 'electron';
import { cpSync, existsSync, readFileSync, watch, writeFileSync, FSWatcher } from 'node:fs';
import { basename, join } from 'node:path';
import { Settings, StartupInfo, Theme } from '../shared/types';
import { log, logsDir } from './log';
import {
  deleteTheme, flushSettings, getSettings, listThemes, loadTheme, saveTheme, setSettings, userDir, writeJsonAtomic,
} from './store';
import { handleAssetProtocol, pickAsset, registerSchemeEarly } from './assets';
import { setupScreenShare } from './screenshare';
import { exportTheme, importThemeDialog } from './themes';

const DISCORD_URL = 'https://discord.com/app';
const DEV = process.argv.includes('--mdc-dev');
const STARTED_HIDDEN = process.argv.includes('--hidden');

process.on('uncaughtException', (e) => log.error('main', e));
process.on('unhandledRejection', (e) => log.error('main', e as Error));

// before 1.1.0 the app was called "Maloja Discord Client": carry the login and settings over
function migrateOldProfile() {
  const dst = app.getPath('userData');
  const src = join(app.getPath('appData'), 'Maloja Discord Client');
  // Electron may have created the userData folder already, so look for the profile inside
  if (existsSync(join(dst, 'Local Storage')) || !existsSync(join(src, 'Local Storage'))) return;
  const skip = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache',
    'GPUPersistentCache', 'ShaderCache', 'blob_storage', 'lockfile', 'DevToolsActivePort', 'logs']);
  try {
    cpSync(src, dst, { recursive: true, filter: (p) => !skip.has(basename(p)) });
    log.info('main', `перенесены данные из ${src}`);
  } catch (e) { log.error('main', e); }
}

migrateOldProfile();
if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) {
  app.quit();
} else {
  boot();
}

function boot() {
  app.setAppUserModelId('uno.slipstream.slipcord'); // required for Windows notifications
  if (DEV) app.commandLine.appendSwitch('remote-debugging-port', '9339'); // debugging only
  // Windows "show animations" off makes Discord drop all its own animations; ours are on, so theirs too
  const st = getSettings();
  if (st.modules.animations && !st.reduceMotion) app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
  registerSchemeEarly();

  let win: BrowserWindow | null = null;
  let tray: Tray | null = null;
  let quitting = false;
  log.info('main', `старт v${app.getVersion()}, electron ${process.versions.electron}`);

  // a second launch shows the window, a second launch with --quit closes the running app
  app.on('second-instance', (_e, argv) => {
    if (argv.includes('--quit')) { quitting = true; app.quit(); } else showWindow();
  });

  const iconPath = () => join(app.getAppPath(), 'build', 'icon.png');

  function showWindow() {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  const statePath = () => join(userDir(), 'window-state.json');
  function loadBounds(): { width: number; height: number; x?: number; y?: number; maximized?: boolean } {
    try { return JSON.parse(readFileSync(statePath(), 'utf8')); } catch { return { width: 1280, height: 800 }; }
  }
  function saveBounds() {
    if (!win || win.isDestroyed()) return;
    const b = win.getNormalBounds();
    try { writeJsonAtomic(statePath(), { ...b, maximized: win.isMaximized() }); } catch { /* ignore */ }
  }

  // let the page load our backgrounds/fonts (mdc-asset:) and images/fonts from BD themes (https:).
  // script-src stays untouched.
  function patchCsp(value: string): string {
    const dirs = value.split(';').map((d) => d.trim()).filter(Boolean);
    const map = new Map<string, string>();
    for (const d of dirs) { const [k, ...rest] = d.split(/\s+/); map.set(k.toLowerCase(), rest.join(' ')); }
    const base = map.get('default-src') ?? '';
    const add: Record<string, string> = {
      'img-src': 'mdc-asset: https: data: blob:',
      'media-src': 'mdc-asset: https: blob:',
      'font-src': 'mdc-asset: https: data:',
      'style-src': 'mdc-asset: https:',
    };
    for (const [k, extra] of Object.entries(add)) {
      if (map.has(k)) map.set(k, `${map.get(k)} ${extra}`);
      else if (map.has('default-src')) map.set(k, `${base} ${extra}`);
    }
    return [...map.entries()].map(([k, v]) => `${k} ${v}`.trim()).join('; ');
  }

  function setupSession(ses: Electron.Session) {
    const chromeMajor = process.versions.chrome.split('.')[0];
    ses.setUserAgent(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`);

    ses.webRequest.onHeadersReceived({ urls: ['https://discord.com/*', 'https://*.discord.com/*'] }, (details, cb) => {
      const headers = details.responseHeaders ?? {};
      if (details.resourceType === 'mainFrame') {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'content-security-policy') headers[key] = headers[key].map(patchCsp);
        }
      }
      cb({ responseHeaders: headers });
    });

    const trusted = (url: string) => {
      try { const h = new URL(url).hostname; return h === 'discord.com' || h.endsWith('.discord.com'); } catch { return false; }
    };
    const allowed = new Set(['notifications', 'media', 'display-capture', 'clipboard-sanitized-write', 'clipboard-read', 'fullscreen', 'speaker-selection']);
    ses.setPermissionRequestHandler((wc, perm, cb, details) => {
      cb(allowed.has(perm) && trusted(details.requestingUrl || wc.getURL()));
    });
    ses.setPermissionCheckHandler((_wc, perm, origin) => allowed.has(perm) && trusted(origin));
    ses.setDevicePermissionHandler(() => false);

    handleAssetProtocol(ses);
    setupScreenShare(ses, () => win);
  }

  function createWindow() {
    const b = loadBounds();
    win = new BrowserWindow({
      width: b.width, height: b.height, x: b.x, y: b.y, minWidth: 940, minHeight: 520,
      frame: false, show: false, backgroundColor: '#1a1b1e', title: 'Slipcord',
      icon: existsSync(iconPath()) ? iconPath() : undefined,
      webPreferences: {
        preload: join(__dirname, 'preload.js'),
        contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
        spellcheck: true, backgroundThrottling: false,
      },
    });
    if (b.maximized) win.maximize();
    const wc = win.webContents;

    win.once('ready-to-show', () => {
      if (!(STARTED_HIDDEN && getSettings().app.startMinimized)) win?.show();
    });
    win.on('maximize', () => wc.send('win:state', { maximized: true }));
    win.on('unmaximize', () => wc.send('win:state', { maximized: false }));
    win.on('resized', saveBounds);
    win.on('moved', saveBounds);
    win.on('close', (e) => {
      saveBounds();
      if (!quitting && getSettings().app.closeToTray) { e.preventDefault(); win?.hide(); }
    });
    win.on('closed', () => { win = null; });

    // Discord links stay in the app, everything else opens in the default browser
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(\w+\.)?discord\.com\/(app|channels|login|register)/.test(url)) {
        wc.loadURL(url);
        return { action: 'deny' };
      }
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      if (!/^https:\/\/(\w+\.)?discord\.com\//.test(url)) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
    });

    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return;
      const k = input.key.toLowerCase();
      if (input.key === 'F12' || (input.control && input.shift && k === 'i')) { wc.toggleDevTools(); e.preventDefault(); }
      else if (input.control && input.shift && k === 's') { wc.send('ui:toggle-settings'); e.preventDefault(); }
      else if (input.key === 'F5' || (input.control && !input.shift && k === 'r')) { wc.reload(); e.preventDefault(); }
    });

    wc.on('render-process-gone', (_e, d) => {
      log.error('main', `страница упала: ${d.reason} (${d.exitCode})`);
      if (d.reason === 'clean-exit') return;
      setTimeout(() => wc.reload(), 800);
    });
    wc.on('unresponsive', () => log.warn('main', 'страница не отвечает'));
    wc.on('responsive', () => log.info('main', 'страница снова отвечает'));
    wc.on('console-message', (details) => {
      if (details.level === 'error' && details.message.includes('[MDC]')) log.error('page', details.message);
    });
    wc.on('page-title-updated', (_e, title) => {
      tray?.setToolTip(title.replace(/\bDiscord\b/, 'Slipcord'));
    });

    wc.loadURL(DISCORD_URL);
  }

  function createTray() {
    const img = existsSync(iconPath()) ? nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip('Slipcord');
    // rebuilt on every open so the theme list is current
    const buildMenu = () => {
      const active = getSettings().activeThemeId;
      const themes = listThemes();
      return Menu.buildFromTemplate([
        { label: 'Открыть', click: showWindow },
        { label: 'Настройки оформления', click: () => { showWindow(); win?.webContents.send('ui:open-settings'); } },
        { label: 'Темы', enabled: themes.length > 0, submenu: themes.map((t) => ({
          label: t.name, type: 'radio' as const, checked: t.id === active,
          click: () => win?.webContents.send('themes:apply', t.id),
        })) },
        { type: 'separator' },
        { label: 'Перезапустить', click: () => restart() },
        { label: 'Выход', click: () => { quitting = true; app.quit(); } },
      ]);
    };
    tray.on('click', showWindow);
    tray.on('right-click', () => tray?.popUpContextMenu(buildMenu()));
  }

  function restart(extra: string[] = []) {
    quitting = true;
    flushSettings();
    const args = process.argv.slice(1).filter((a) => a !== '--hidden');
    app.relaunch({ args: [...args, ...extra] });
    app.exit(0);
  }

  function applyAutostart(s: Settings) {
    if (!app.isPackaged) return; 
    app.setLoginItemSettings({ openAtLogin: s.app.autostart, args: ['--hidden'] });
  }

  let cssWatcher: FSWatcher | null = null;
  const cssPath = () => join(userDir(), 'custom.css');
  function openCssExternally() {
    writeFileSync(cssPath(), getSettings().theme.customCss, 'utf8');
    if (!cssWatcher) {
      let t: NodeJS.Timeout | null = null;
      cssWatcher = watch(cssPath(), () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          try {
            const css = readFileSync(cssPath(), 'utf8');
            const s = getSettings();
            if (css === s.theme.customCss) return;
            setSettings({ ...s, theme: { ...s.theme, customCss: css } });
            win?.webContents.send('css:changed', css);
          } catch (e) { log.error('css', e); }
        }, 150);
      });
    }
    shell.openPath(cssPath());
  }

  const fromWin = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => !!win && e.sender === win.webContents;

  ipcMain.on('app:startup', (e) => {
    const info: StartupInfo = { version: app.getVersion(), isMaximized: !!win?.isMaximized(), dev: DEV };
    e.returnValue = fromWin(e) ? { info, settings: getSettings() } : null;
  });
  ipcMain.on('win:minimize', (e) => fromWin(e) && win?.minimize());
  ipcMain.on('win:maximize', (e) => { if (fromWin(e) && win) win.isMaximized() ? win.unmaximize() : win.maximize(); });
  ipcMain.on('win:close', (e) => fromWin(e) && win?.close());
  ipcMain.on('win:show', (e) => fromWin(e) && showWindow());
  ipcMain.on('app:restart', (e) => { if (fromWin(e)) restart(); });
  ipcMain.on('log:write', (e, level: string, scope: string, msg: string) => {
    if (!fromWin(e)) return;
    const fn = level === 'error' ? log.error : level === 'warn' ? log.warn : log.info;
    fn(`page:${String(scope).slice(0, 40)}`, String(msg).slice(0, 4000));
  });
  ipcMain.on('logs:open', (e) => fromWin(e) && shell.openPath(logsDir()));
  ipcMain.on('link:open', (e, url: string) => {
    if (fromWin(e) && /^https:\/\/(t\.me|github\.com|betterdiscord\.app)\//.test(url)) shell.openExternal(url);
  });
  ipcMain.on('settings:set', (e, s: Settings) => {
    if (!fromWin(e)) return;
    const prev = getSettings();
    setSettings(s);
    if (prev.app.autostart !== s.app.autostart) applyAutostart(getSettings());
  });
  ipcMain.on('css:open-external', (e) => fromWin(e) && openCssExternally());
  ipcMain.handle('asset:pick', (e, kind: 'background' | 'font') => (fromWin(e) && win ? pickAsset(win, kind) : null));
  ipcMain.handle('themes:list', (e) => (fromWin(e) ? listThemes() : []));
  ipcMain.handle('themes:load', (e, id: string) => (fromWin(e) ? loadTheme(id) : null));
  ipcMain.handle('themes:save', (e, t: Theme) => (fromWin(e) ? saveTheme(t) : null));
  ipcMain.handle('themes:delete', (e, id: string) => { if (fromWin(e)) deleteTheme(id); });
  ipcMain.handle('themes:export', (e, t: Theme) => (fromWin(e) && win ? exportTheme(win, t) : null));
  ipcMain.handle('themes:import', async (e) => {
    if (!fromWin(e) || !win) return null;
    try { return await importThemeDialog(win); } catch (err) { log.error('themes', err); return { error: String((err as Error).message ?? err) }; }
  });

  app.whenReady().then(() => {
    setupSession(session.defaultSession);
    createWindow();
    createTray();
    applyAutostart(getSettings());
  });

  app.on('before-quit', () => { quitting = true; flushSettings(); saveBounds(); });
  app.on('window-all-closed', () => app.quit());
}
