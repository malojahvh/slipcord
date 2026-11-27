// Logger, preload side: styles for the marks, bridge to src/inject/main-world.ts, settings tab
import { webFrame } from 'electron';
import { Settings } from '../../shared/types';
import { S } from '../../shared/selectors';
import { getSettings, h, Module, plog, reportModuleError, setStyle } from '../core';
import { registerTab, set } from '../settings/panel';
import { btn, hint, section, toggle } from '../settings/ui';
import { toast } from '../ui-host';

declare const __MAIN_WORLD_SRC__: string;

const CSS = `
  ${S.messageItem}[data-mdc-deleted] { position: relative; isolation: isolate; }
  ${S.messageItem}[data-mdc-deleted]::before {
    content: ""; position: absolute; inset: 0; pointer-events: none; z-index: -1;
    background: rgba(240, 71, 71, .10); box-shadow: inset 3px 0 0 #f04747;
    animation: mdc-del-in .45s ease both;
  }
  @keyframes mdc-del-in { from { opacity: 0; } to { opacity: 1; } }
  .mdc-del-note { position: relative; color: #f26b6b; font-size: 12px; line-height: 16px; margin: 2px 0 2px;
    opacity: .95; animation: mdc-del-in .45s ease both; user-select: none; }
  .mdc-edit { position: relative; font-size: 12px; line-height: 16px; margin: 2px 0; }
  .mdc-edit-btn { all: unset; cursor: pointer; color: var(--text-muted, #949ba4); font-size: 12px; transition: opacity .15s ease; }
  .mdc-edit-btn:hover { opacity: .75; text-decoration: underline; }
  .mdc-edit-list { display: none; margin-top: 4px; padding: 6px 10px; border-radius: 8px; background: rgba(0,0,0,.22);
    border-left: 2px solid var(--mdc-accent, #7c6cff); max-width: 720px; }
  .mdc-edit.open .mdc-edit-list { display: block; animation: mdc-del-in .2s ease both; }
  .mdc-edit-old { color: var(--text-muted, #949ba4); white-space: pre-wrap; word-break: break-word; margin: 2px 0; }
  .mdc-edit-old s { text-decoration-color: rgba(242,107,107,.85); }
  .mdc-edit-time { font-size: 11px; opacity: .7; }
  .mdc-edit-new { color: var(--text-default, #dbdee1); white-space: pre-wrap; word-break: break-word; margin-top: 4px; }
`;

let listening = false;

// injected once at startup, before Discord's scripts (the notification hook needs that)
const mainWorldReady: Promise<unknown> = webFrame.executeJavaScript(__MAIN_WORLD_SRC__)
  .catch((e) => plog.error('main-world', e));

function cfgOf(s: Settings) {
  return { enabled: true, ignoreSelf: s.logger.ignoreSelf, excludedGuilds: s.logger.excludedGuilds, excludedChannels: s.logger.excludedChannels };
}

export async function callMain<T = unknown>(expr: string): Promise<T | null> {
  await mainWorldReady;
  return webFrame.executeJavaScript(`(() => { try { const L = window.__mdcLogger; return L ? (${expr}) : null; } catch (e) { return null; } })()`)
    .catch(() => null) as Promise<T | null>;
}

function onMessage(e: MessageEvent) {
  if (e.source !== window || !e.data || typeof e.data.__mdc !== 'string') return;
  if (e.data.__mdc === 'logger-error') {
    plog.error('logger', String(e.data.data));
    reportModuleError('logger', new Error(String(e.data.data).split('\n')[0]));
  } else if (e.data.__mdc === 'log') {
    plog.warn('main-world', String(e.data.data));
  } else if (e.data.__mdc === 'logger-ready') {
    plog.info('logger', 'подключён к Discord');
  }
}

export const loggerModule: Module = {
  id: 'logger',
  name: 'Логгер сообщений',
  enabled: (s) => s.modules.logger,
  start(s) {
    setStyle('logger', CSS);
    if (!listening) { window.addEventListener('message', onMessage); listening = true; }
    callMain(`L.configure(${JSON.stringify(cfgOf(s))})`);
  },
  update(s, prev) {
    if (JSON.stringify(s.logger) !== JSON.stringify(prev.logger)) callMain(`L.configure(${JSON.stringify(cfgOf(s))})`);
  },
  stop() {
    setStyle('logger', null);
    callMain('L.configure({ enabled: false })');
  },
};

function currentPlace(): { guild: string | null; channel: string | null } {
  const m = /^\/channels\/(@me|\d+)\/(\d+)/.exec(location.pathname);
  if (!m) return { guild: null, channel: null };
  return { guild: m[1] === '@me' ? null : m[1], channel: m[2] };
}

registerTab({
  id: 'logger', title: 'Логгер', order: 50,
  render() {
    const s = getSettings();
    const stats = h('div', { class: 'hint' }, 'Загрузка…');
    callMain<{ deleted: number; edited: number; ready: boolean; broken: string }>('L.stats()').then((st) => {
      if (!st) { stats.textContent = s.modules.logger ? 'Логгер запускается…' : 'Логгер выключен'; return; }
      stats.textContent = st.broken ? `Ошибка: ${st.broken}` : `В памяти: удалённых ${st.deleted}, изменённых ${st.edited}${st.ready ? '' : ' (ждёт загрузки Discord)'}`;
    });

    const exList = h('div', {});
    const paintEx = () => {
      const cur = getSettings().logger;
      if (!cur.excludedGuilds.length && !cur.excludedChannels.length) { exList.replaceChildren(h('div', { class: 'hint' }, 'Исключений нет')); return; }
      callMain<{ guilds: Record<string, string>; channels: Record<string, string> }>(
        `L.describe(${JSON.stringify({ guilds: cur.excludedGuilds, channels: cur.excludedChannels })})`,
      ).then((names) => {
        const row = (label: string, onRemove: () => void) => h('div', { class: 'modst' }, h('span', {}, label), btn('Убрать', onRemove));
        exList.replaceChildren(
          ...cur.excludedGuilds.map((id) => row(`Сервер: ${names?.guilds[id] ?? id}`, () => { set((d) => { d.logger.excludedGuilds = d.logger.excludedGuilds.filter((x) => x !== id); }); paintEx(); })),
          ...cur.excludedChannels.map((id) => row(`Канал: ${names?.channels[id] ?? id}`, () => { set((d) => { d.logger.excludedChannels = d.logger.excludedChannels.filter((x) => x !== id); }); paintEx(); })),
        );
      });
    };
    paintEx();

    const place = currentPlace();
    return h('div', {},
      section('Удалённые и изменённые сообщения',
        toggle('Логгер сообщений', s.modules.logger, (v) => set((d) => { d.modules.logger = v; }),
          'Удалённые сообщения остаются в чате с красной пометкой, у изменённых — история правок'),
        toggle('Не отмечать мои сообщения', s.logger.ignoreSelf, (v) => set((d) => { d.logger.ignoreSelf = v; })),
        stats,
        h('div', { class: 'btns' }, btn('Очистить логи', async () => {
          await callMain('L.clear()');
          toast('Логи очищены');
        }, 'dng')),
        hint('Работает только с сообщениями, которые уже пришли в клиент. Никаких запросов к Discord. Хранится в памяти до закрытия приложения, на диск не пишется.'),
      ),
      section('Исключения',
        exList,
        h('div', { class: 'btns' },
          btn('Исключить этот сервер', () => {
            if (!place.guild) { toast('Сейчас открыт не сервер'); return; }
            set((d) => { if (!d.logger.excludedGuilds.includes(place.guild!)) d.logger.excludedGuilds.push(place.guild!); });
            paintEx();
          }),
          btn('Исключить этот канал', () => {
            if (!place.channel) { toast('Сейчас не открыт канал'); return; }
            set((d) => { if (!d.logger.excludedChannels.includes(place.channel!)) d.logger.excludedChannels.push(place.channel!); });
            paintEx();
          }),
        ),
        hint('Откройте нужный сервер или канал, затем нажмите кнопку. В исключениях логгер не работает.'),
      ),
    );
  },
});
