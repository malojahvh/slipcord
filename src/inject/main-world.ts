// Runs in the page's main world, not in the preload. Two things live here:
// - a Notification wrapper so clicking a notification brings the window back
// - the message logger. It adds an interceptor to Discord's Flux dispatcher: MESSAGE_DELETE for a
//   message that is already in the client cache is swallowed, so the message stays and gets marked.
//   MESSAGE_UPDATE goes through, we only remember the previous text. No API requests, memory only.
// Anything failing here turns the logger off, Discord keeps working.
import { S } from '../shared/selectors';

interface Cfg { enabled: boolean; ignoreSelf: boolean; excludedGuilds: string[]; excludedChannels: string[]; }
interface Deleted { id: string; channelId: string; guildId: string | null; at: number; action: any; }
interface EditEntry { content: string; at: number; }

type AnyObj = Record<string, any>;

(() => {
  try {
    const W = window as unknown as AnyObj;
    const Orig = W.Notification;
    if (!Orig || Orig.__mdc) return;
    const Wrapped = function (this: unknown, title: string, opts?: NotificationOptions) {
      const n = new Orig(title, opts);
      n.addEventListener('click', () => { try { W.Slipcord?.focusWindow(); } catch { /* ignore */ } });
      return n;
    } as unknown as AnyObj;
    Wrapped.prototype = Orig.prototype;
    Object.defineProperty(Wrapped, 'permission', { get: () => Orig.permission });
    Wrapped.requestPermission = Orig.requestPermission.bind(Orig);
    Wrapped.__mdc = true;
    W.Notification = Wrapped;
  } catch (e) {
    window.postMessage({ __mdc: 'log', data: `notification hook: ${(e as Error)?.message}` }, location.origin);
  }
})();

(() => {
  const W = window as unknown as AnyObj;
  if (W.__mdcLogger) return;

  let cfg: Cfg = { enabled: false, ignoreSelf: false, excludedGuilds: [], excludedChannels: [] };
  let dispatcher: AnyObj | null = null;
  let stores: { messages?: AnyObj; channels?: AnyObj; users?: AnyObj; guilds?: AnyObj } = {};
  let interceptor: ((a: AnyObj) => boolean) | null = null;
  let broken = '';
  const deleted = new Map<string, Deleted>();
  const edits = new Map<string, { channelId: string; history: EditEntry[] }>();

  const post = (kind: string, data: unknown) => {
    try { window.postMessage({ __mdc: kind, data }, location.origin); } catch { /* ignore */ }
  };
  const fail = (where: string, e: unknown) => {
    broken = `${where}: ${(e as Error)?.message ?? e}`;
    post('logger-error', `${broken}\n${(e as Error)?.stack ?? ''}`);
    try { detach(); } catch { /* ignore */ }
  };

  function getRequire(): AnyObj | null {
    const chunk = W.webpackChunkdiscord_app;
    if (!Array.isArray(chunk)) return null;
    // there are several webpack runtimes and each one calls us back; the app is the biggest one
    const reqs: AnyObj[] = [];
    chunk.push([[Symbol('mdc')], {}, (r: AnyObj) => { reqs.push(r); }]);
    chunk.pop();
    reqs.sort((a, b) => Object.keys(b.c ?? {}).length - Object.keys(a.c ?? {}).length);
    return reqs[0] ?? null;
  }

  function findInternals(): boolean {
    const req = getRequire();
    if (!req?.c) return false;
    const seen = new Set<unknown>();
    for (const mod of Object.values<AnyObj>(req.c)) {
      const ex = mod?.exports;
      if (!ex || (typeof ex !== 'object' && typeof ex !== 'function')) continue;
      const list: unknown[] = [ex];
      try { for (const k of Object.keys(ex)) list.push(ex[k]); } catch { /* throwing getter */ }
      for (const c of list as AnyObj[]) {
        if (!c || typeof c !== 'object' || seen.has(c)) continue;
        seen.add(c);
        try {
          // lazy Proxy exports answer to any property name, so check for a real array
          if (!dispatcher && Array.isArray(c._interceptors) && typeof c.addInterceptor === 'function' && typeof c._dispatch === 'function') dispatcher = c;
          if (typeof c.getName === 'function' && !('$$loader' in c)) {
            const n = c.getName();
            if (n === 'MessageStore' && typeof c.getMessage === 'function') stores.messages = c;
            else if (n === 'ChannelStore' && typeof c.getChannel === 'function') stores.channels = c;
            else if (n === 'UserStore' && typeof c.getCurrentUser === 'function') stores.users = c;
            else if (n === 'GuildStore' && typeof c.getGuild === 'function') stores.guilds = c;
          }
        } catch { /* not ours */ }
      }
    }
    return !!(dispatcher && stores.messages && stores.channels);
  }

  const guildOf = (channelId: string, hint?: string | null) => {
    if (hint) return hint;
    try { return stores.channels?.getChannel(channelId)?.guild_id ?? null; } catch { return null; }
  };
  const excluded = (channelId: string, guildId: string | null) =>
    cfg.excludedChannels.includes(channelId) || (!!guildId && cfg.excludedGuilds.includes(guildId));
  const myId = () => { try { return stores.users?.getCurrentUser()?.id ?? ''; } catch { return ''; } };

  function shouldKeep(channelId: string, id: string, guildHint?: string | null): Deleted | null {
    const msg = stores.messages!.getMessage(channelId, id);
    if (!msg) return null; // never reached this client, nothing to show
    const guildId = guildOf(channelId, guildHint);
    if (excluded(channelId, guildId)) return null;
    if (cfg.ignoreSelf && msg.author?.id === myId()) return null;
    return { id, channelId, guildId, at: Date.now(), action: null };
  }

  function onAction(a: AnyObj): boolean {
    if (!cfg.enabled || a.__mdcPass) return false;
    try {
      if (a.type === 'MESSAGE_DELETE' && a.id && a.channelId) {
        if (deleted.has(a.id)) return true;
        const rec = shouldKeep(a.channelId, a.id, a.guildId);
        if (!rec) return false;
        rec.action = { ...a };
        deleted.set(a.id, rec);
        schedule();
        return true; // swallowed, the message stays in the chat
      }
      if (a.type === 'MESSAGE_DELETE_BULK' && Array.isArray(a.ids) && a.channelId) {
        const rest: string[] = [];
        for (const id of a.ids) {
          const rec = deleted.has(id) ? null : shouldKeep(a.channelId, id, a.guildId);
          if (rec) { rec.action = { type: 'MESSAGE_DELETE', id, channelId: a.channelId, guildId: a.guildId }; deleted.set(id, rec); }
          else if (!deleted.has(id)) rest.push(id);
        }
        schedule();
        if (rest.length === 0) return true;
        a.ids = rest; // the rest gets deleted as usual
        return false;
      }
      if (a.type === 'MESSAGE_UPDATE' && a.message?.id && typeof a.message.content === 'string') {
        const m = a.message;
        const channelId = m.channel_id;
        if (excluded(channelId, guildOf(channelId, m.guild_id))) return false;
        const old = stores.messages!.getMessage(channelId, m.id);
        if (old && typeof old.content === 'string' && old.content !== m.content) {
          const e = edits.get(m.id) ?? { channelId, history: [] as EditEntry[] };
          e.history.push({ content: old.content, at: Date.now() });
          if (e.history.length > 50) e.history.shift();
          edits.set(m.id, e);
          schedule();
        }
      }
    } catch (e) {
      fail('перехват', e);
    }
    return false;
  }

  function attach() {
    if (!dispatcher || interceptor) return;
    interceptor = (a) => onAction(a);
    dispatcher.addInterceptor(interceptor);
    startDom();
  }

  function detach() {
    if (dispatcher && interceptor) {
      const i = dispatcher._interceptors.indexOf(interceptor);
      if (i >= 0) dispatcher._interceptors.splice(i, 1);
    }
    interceptor = null;
    stopDom();
  }

  // replay the held deletes (messages disappear) and forget the edit history
  function clear() {
    const pending = [...deleted.values()];
    deleted.clear();
    edits.clear();
    for (const r of pending) {
      try { dispatcher?.dispatch({ ...r.action, __mdcPass: true }); } catch { /* ignore */ }
    }
    document.querySelectorAll('.mdc-del-note, .mdc-edit').forEach((n) => n.remove());
    document.querySelectorAll('[data-mdc-deleted]').forEach((n) => n.removeAttribute('data-mdc-deleted'));
  }

  const fmtTime = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  let mo: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // not rAF: it stops firing while the window is covered by other windows
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; try { decorate(); } catch (e) { fail('отрисовка', e); } }, 16);
  }

  const article = (li: Element) => li.querySelector('[role="article"]') ?? li.firstElementChild;

  function decorate() {
    for (const r of deleted.values()) {
      const li = document.querySelector(S.messageItemById(r.channelId, r.id));
      if (!li) continue;
      if (!li.hasAttribute('data-mdc-deleted')) li.setAttribute('data-mdc-deleted', '');
      const host = article(li);
      if (host && !host.querySelector(':scope > .mdc-del-note')) {
        const note = document.createElement('div');
        note.className = 'mdc-del-note';
        // ️ (U+FE0F) makes Windows draw the colour emoji instead of the text glyph
        note.textContent = `🗑️ Пользователь удалил это сообщение · ${fmtTime(r.at)}`;
        host.appendChild(note);
      }
    }
    for (const [id, e] of edits) {
      const li = document.querySelector(S.messageItemById(e.channelId, id));
      if (!li) continue;
      const host = article(li);
      if (!host) continue;
      let box = host.querySelector(':scope > .mdc-edit') as HTMLElement | null;
      if (box && Number(box.dataset.n) === e.history.length) continue;
      box?.remove();
      box = buildEditBox(id, e.history);
      host.appendChild(box);
    }
  }

  function buildEditBox(id: string, history: EditEntry[]) {
    const box = document.createElement('div');
    box.className = 'mdc-edit';
    box.dataset.n = String(history.length);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mdc-edit-btn';
    btn.textContent = `✎ изменено${history.length > 1 ? ` ${history.length} раза` : ''} · история`;
    const list = document.createElement('div');
    list.className = 'mdc-edit-list';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = box.classList.toggle('open');
      if (!open) return;
      list.replaceChildren();
      for (const h of history) {
        const row = document.createElement('div');
        row.className = 'mdc-edit-old';
        const s = document.createElement('s');
        s.textContent = h.content || '(пусто)';
        const t = document.createElement('span');
        t.className = 'mdc-edit-time';
        t.textContent = ` — до ${fmtTime(h.at)}`;
        row.append(s, t);
        list.append(row);
      }
      const cur = document.createElement('div');
      cur.className = 'mdc-edit-new';
      let now = '';
      try { now = stores.messages!.getMessage(edits.get(id)!.channelId, id)?.content ?? ''; } catch { /* ignore */ }
      cur.textContent = `Сейчас: ${now}`;
      list.append(cur);
    });
    box.append(btn, list);
    return box;
  }

  function startDom() {
    if (mo) return;
    const target = document.body ?? document.documentElement;
    mo = new MutationObserver(() => { if (deleted.size || edits.size) schedule(); });
    mo.observe(target, { childList: true, subtree: true });
    schedule();
  }
  function stopDom() { mo?.disconnect(); mo = null; }

  // the webpack search only starts once the logger is switched on
  let tries = 0;
  let booted = false;
  function boot() {
    booted = true;
    if (broken) return;
    try {
      if (!findInternals()) {
        if (++tries > 90) { fail('запуск', new Error('не найден диспетчер/хранилище сообщений Discord (Discord обновился?)')); return; }
        setTimeout(boot, 1000);
        return;
      }
      post('logger-ready', null);
      if (cfg.enabled) attach();
    } catch (e) { fail('запуск', e); }
  }

  const api = {
    configure(next: Partial<Cfg>) {
      const was = cfg.enabled;
      cfg = { ...cfg, ...next };
      if (broken) return;
      if (cfg.enabled && !booted) { boot(); return; }
      if (cfg.enabled && !was && dispatcher) attach();
      if (!cfg.enabled && was) { clear(); detach(); }
      // a new exclusion releases the messages held in that place
      for (const r of [...deleted.values()]) {
        if (excluded(r.channelId, r.guildId)) { deleted.delete(r.id); try { dispatcher?.dispatch({ ...r.action, __mdcPass: true }); } catch { /* ignore */ } }
      }
    },
    clear() { try { clear(); } catch (e) { fail('очистка', e); } },
    stats() { return { deleted: deleted.size, edited: edits.size, ready: !!dispatcher && !broken, broken }; },
    // names for the exclusion list in settings
    describe(ids: { guilds: string[]; channels: string[] }) {
      const g: Record<string, string> = {};
      const c: Record<string, string> = {};
      try { for (const id of ids.guilds) g[id] = stores.guilds?.getGuild(id)?.name ?? id; } catch { /* ignore */ }
      try {
        for (const id of ids.channels) {
          const ch = stores.channels?.getChannel(id);
          c[id] = ch ? (ch.name || (ch.rawRecipients ?? []).map((u: AnyObj) => u.global_name || u.username).join(', ') || id) : id;
        }
      } catch { /* ignore */ }
      return { guilds: g, channels: c };
    },
  };
  Object.defineProperty(W, '__mdcLogger', { value: api, enumerable: false });
})();
