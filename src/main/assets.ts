// mdc-asset://a/<name> serves user files from <userData>/assets, mdc-asset://builtin/... serves
// files shipped with the app. Range requests are supported, videos need them to loop and seek.
import { protocol, dialog, BrowserWindow } from 'electron';
import { createReadStream, statSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname, basename, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { ASSET_SCHEME } from '../shared/types';
import { assetsDir } from './store';
import { log } from './log';

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.css': 'text/css',
};

export function registerSchemeEarly() {
  protocol.registerSchemesAsPrivileged([{
    scheme: ASSET_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: false },
  }]);
}

export function handleAssetProtocol(ses: Electron.Session) {
  ses.protocol.handle(ASSET_SCHEME, (req) => {
    try {
      const url = new URL(req.url);
      let file: string;
      let name: string;
      if (url.hostname === 'builtin') {
        // files shipped with the app; normalize and make sure we stay inside dist/builtin
        const root = join(__dirname, 'builtin');
        file = normalize(join(root, decodeURIComponent(url.pathname)));
        if (!file.startsWith(root + sep)) return new Response('forbidden', { status: 403 });
        name = basename(file);
      } else {
        name = basename(decodeURIComponent(url.pathname)); // basename blocks ../
        file = join(assetsDir(), name);
      }
      if (!existsSync(file)) return new Response('not found', { status: 404 });
      const size = statSync(file).size;
      const type = MIME[extname(name).toLowerCase()] ?? 'application/octet-stream';
      const headers: Record<string, string> = {
        'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache',
      };
      const range = req.headers.get('range');
      const m = range && /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : size - 1;
        if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
        end = Math.min(end, size - 1);
        if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
        headers['Content-Length'] = String(end - start + 1);
        return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, { status: 206, headers });
      }
      headers['Content-Length'] = String(size);
      return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { status: 200, headers });
    } catch (e) {
      log.error('assets', e);
      return new Response('error', { status: 500 });
    }
  });
}

// named by a hash of path + size + mtime (hashing a big video is slow), so the same file is not copied twice
export function importAssetFile(src: string): string {
  const st = statSync(src);
  const hash = createHash('sha256').update(`${src}|${st.size}|${st.mtimeMs}`);
  const ext = extname(src).toLowerCase();
  const name = hash.digest('hex').slice(0, 16) + ext;
  const dst = join(assetsDir(), name);
  if (!existsSync(dst)) copyFileSync(src, dst);
  return name;
}

export type AssetKind = 'background' | 'font';

export async function pickAsset(win: BrowserWindow, kind: AssetKind): Promise<{ name: string; type: 'image' | 'video' | 'font' } | null> {
  const filters = kind === 'font'
    ? [{ name: 'Шрифты', extensions: ['ttf', 'otf', 'woff', 'woff2'] }]
    : [{ name: 'Картинки и видео', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'mp4', 'webm'] }];
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const name = importAssetFile(r.filePaths[0]);
  const ext = extname(name);
  const type = kind === 'font' ? 'font' : ['.mp4', '.webm', '.mov'].includes(ext) ? 'video' : 'image';
  log.info('assets', `добавлен ${kind}: ${name}`);
  return { name, type };
}

export const assetPath = (name: string) => join(assetsDir(), basename(name));
