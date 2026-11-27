// getDisplayMedia from Discord -> our own screen/window picker -> chosen source
import { BrowserWindow, desktopCapturer, ipcMain, session } from 'electron';
import { join } from 'node:path';
import { log } from './log';

let pickerOpen = false;

export function setupScreenShare(ses: Electron.Session, getParent: () => BrowserWindow | null) {
  ses.setDisplayMediaRequestHandler(async (_req, callback) => {
    if (pickerOpen) { callback({}); return; }
    pickerOpen = true;
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcons: true,
      });
      const choice = await showPicker(getParent(), sources.map((s) => ({
        id: s.id, name: s.name, isScreen: s.id.startsWith('screen:'),
        thumb: s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL(),
        icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : '',
      })));
      const src = choice && sources.find((s) => s.id === choice.id);
      if (!src) { callback({}); return; }
      log.info('screenshare', `источник: ${src.name}, звук: ${choice!.audio}`);
      // loopback audio only works for whole screens on Windows
      callback(choice!.audio ? { video: src, audio: 'loopback' } : { video: src });
    } catch (e) {
      log.error('screenshare', e);
      callback({});
    } finally {
      pickerOpen = false;
    }
  }, { useSystemPicker: false });
}

interface PickerSource { id: string; name: string; isScreen: boolean; thumb: string; icon: string; }

function showPicker(parent: BrowserWindow | null, sources: PickerSource[]): Promise<{ id: string; audio: boolean } | null> {
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      parent: parent ?? undefined, modal: !!parent, width: 820, height: 560, resizable: false,
      minimizable: false, maximizable: false, frame: false, show: false, backgroundColor: '#15161a',
      webPreferences: {
        preload: join(__dirname, 'picker-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
        session: session.fromPartition('mdc-picker'),
      },
    });
    let done = false;
    const finish = (v: { id: string; audio: boolean } | null) => {
      if (done) return;
      done = true;
      ipcMain.removeHandler('picker:sources');
      ipcMain.removeAllListeners('picker:choose');
      if (!win.isDestroyed()) win.close();
      resolve(v);
    };
    ipcMain.handle('picker:sources', () => sources);
    ipcMain.on('picker:choose', (e, v) => {
      if (e.sender !== win.webContents) return;
      finish(v && typeof v.id === 'string' ? { id: v.id, audio: !!v.audio } : null);
    });
    win.on('closed', () => finish(null));
    win.once('ready-to-show', () => win.show());
    win.loadFile(join(__dirname, 'picker.html'));
  });
}
