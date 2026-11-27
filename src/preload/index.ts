import { contextBridge } from 'electron';
import { getSettings, ipc, onSettings, plog, registerModule, setStyle, startup, whenBody } from './core';
import { LOGO_SVG } from '../shared/logo-svg';
import { S } from '../shared/selectors';
import { mountTitlebar } from './titlebar';
import { toast } from './ui-host';
import { backgroundModule } from './modules/background';
import { glassModule } from './modules/glass';
import { colorsModule } from './modules/colors';
import { animationsModule, syncUiMotion } from './modules/animations';
import { loggerModule } from './modules/logger';
import { customCssModule } from './modules/customcss';
import './settings/themes-tab';
import { openPanel, togglePanel } from './settings/panel';

function guard(name: string, fn: () => void) {
  try { fn(); } catch (e) { plog.error(name, e); }
}

// the only things the page itself can call
guard('bridge', () => {
  contextBridge.exposeInMainWorld('Slipcord', {
    version: startup.version,
    focusWindow: () => ipc.send('win:show'),
  });
});

guard('titlebar', () => mountTitlebar(() => togglePanel()));

// our logo instead of Discord's on the DM button (with a white accent it was a blank white square)
guard('brand', () => {
  const logo = `url("data:image/svg+xml;base64,${btoa(LOGO_SVG)}")`;
  setStyle('brand', `
    ${S.homeButton} { background: ${logo} center / cover no-repeat !important; }
    ${S.homeButton} > * { opacity: 0 !important; }
  `);
});
ipc.on('ui:toggle-settings', () => guard('settings', togglePanel));
ipc.on('ui:open-settings', () => guard('settings', () => openPanel()));
// fallback, the main process catches Ctrl+Shift+S first
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === 'KeyS') {
    e.preventDefault(); e.stopPropagation();
    guard('settings', togglePanel);
  }
}, true);

for (const m of [backgroundModule, glassModule, colorsModule, animationsModule, loggerModule, customCssModule]) guard(`register:${m.id}`, () => registerModule(m));
guard('motion', () => { syncUiMotion(getSettings()); onSettings((s) => syncUiMotion(s)); });

window.addEventListener('error', (e) => plog.error('window', `${e.message} @ ${e.filename}:${e.lineno}`));
plog.info('preload', 'загружен');
