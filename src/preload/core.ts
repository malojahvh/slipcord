import { ipcRenderer } from 'electron';
import { Settings, StartupInfo } from '../shared/types';

export const ipc = {
  send: (ch: string, ...a: unknown[]) => ipcRenderer.send(ch, ...a),
  invoke: <T = unknown>(ch: string, ...a: unknown[]) => ipcRenderer.invoke(ch, ...a) as Promise<T>,
  on: (ch: string, fn: (...a: any[]) => void) => ipcRenderer.on(ch, (_e, ...a) => fn(...a)),
};

export const plog = {
  info: (scope: string, msg: unknown) => ipc.send('log:write', 'info', scope, fmt(msg)),
  warn: (scope: string, msg: unknown) => ipc.send('log:write', 'warn', scope, fmt(msg)),
  error: (scope: string, msg: unknown) => { console.error('[MDC]', scope, msg); ipc.send('log:write', 'error', scope, fmt(msg)); },
};
function fmt(m: unknown) { return m instanceof Error ? `${m.message}\n${m.stack}` : typeof m === 'string' ? m : JSON.stringify(m); }

const boot = ipcRenderer.sendSync('app:startup') as { info: StartupInfo; settings: Settings } | null;
export const startup: StartupInfo = boot?.info ?? { version: '?', isMaximized: false, dev: false };
let settings: Settings = boot!.settings;

type Listener = (s: Settings, prev: Settings) => void;
const listeners = new Set<Listener>();
export const getSettings = () => settings;
export function onSettings(fn: Listener) { listeners.add(fn); return () => listeners.delete(fn); }

// applies right away; main writes it to disk with a small delay
export function updateSettings(mut: (draft: Settings) => void, persist = true) {
  const prev = settings;
  const next = structuredClone(settings);
  mut(next);
  settings = next;
  for (const l of listeners) { try { l(settings, prev); } catch (e) { plog.error('settings-listener', e); } }
  if (persist) ipc.send('settings:set', settings);
}

export interface Module {
  id: string;                         // key in settings.modules
  name: string;
  enabled(s: Settings): boolean;
  start(s: Settings): void;
  update?(s: Settings, prev: Settings): void;
  stop(): void;                       // must undo everything start() did
}

export interface ModuleStatus { id: string; name: string; running: boolean; error: string; }
const mods: { m: Module; running: boolean; error: string }[] = [];

function safely(entry: { m: Module; running: boolean; error: string }, what: string, fn: () => void) {
  try { fn(); } catch (e) {
    entry.error = `${what}: ${(e as Error)?.message ?? e}`;
    plog.error(`module:${entry.m.id}`, e);
    // a broken module is switched off, the rest keeps running
    if (entry.running) { entry.running = false; try { entry.m.stop(); } catch { /* ignore */ } }
  }
}

export function registerModule(m: Module) {
  const entry = { m, running: false, error: '' };
  mods.push(entry);
  sync(entry, settings, settings);
}

function sync(entry: { m: Module; running: boolean; error: string }, s: Settings, prev: Settings) {
  let want = false;
  try { want = entry.m.enabled(s); } catch { want = false; }
  if (want && !entry.running) {
    if (entry.error) return; // no automatic restart, there is a button in settings
    entry.running = true;
    safely(entry, 'запуск', () => entry.m.start(s));
  } else if (!want && entry.running) {
    entry.running = false;
    safely(entry, 'остановка', () => entry.m.stop());
  } else if (want && entry.running && entry.m.update) {
    safely(entry, 'обновление', () => entry.m.update!(s, prev));
  }
}

onSettings((s, prev) => { for (const e of mods) sync(e, s, prev); });

export function moduleStatuses(): ModuleStatus[] {
  return mods.map((e) => ({ id: e.m.id, name: e.m.name, running: e.running, error: e.error }));
}
export function retryModule(id: string) {
  const e = mods.find((x) => x.m.id === id);
  if (!e) return;
  e.error = '';
  sync(e, settings, settings);
}
// for errors in async code (timers, observers)
export function reportModuleError(id: string, err: unknown) {
  const e = mods.find((x) => x.m.id === id);
  if (!e) return;
  safely(e, 'работа', () => { throw err; });
}

export function whenRoot(fn: (root: HTMLElement) => void) {
  if (document.documentElement) { fn(document.documentElement); return; }
  const mo = new MutationObserver(() => {
    if (document.documentElement) { mo.disconnect(); fn(document.documentElement); }
  });
  mo.observe(document, { childList: true });
}

// Our CSS variables go into a <style> (:root {...}), not into <html style>: Discord overwrites that
// attribute. null removes a variable.
const cssVars = new Map<string, string>();
let varsQueued = false;
export function setVars(vars: Record<string, string | null>) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) cssVars.delete(k); else cssVars.set(k, v); }
  if (varsQueued) return;
  // one write per burst; microtask, not rAF (rAF stops while the window is covered)
  varsQueued = true;
  queueMicrotask(() => {
    varsQueued = false;
    setStyle('vars', `:root { ${[...cssVars].map(([k, v]) => `${k}: ${v};`).join(' ')} }`);
  });
}

export function whenBody(fn: () => void) {
  if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn, { once: true });
}

// <style> appended to <html>; Discord leaves nodes outside head/body alone
export function setStyle(id: string, css: string | null) {
  const elId = `mdc-style-${id}`;
  let el = document.getElementById(elId) as HTMLStyleElement | null;
  if (css === null) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('style');
    el.id = elId;
    whenRoot((r) => r.appendChild(el!));
  }
  if (el.textContent !== css) el.textContent = css;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Record<string, any> = {}, ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c as Node | string);
  return el;
}

export const debounce = <A extends unknown[]>(fn: (...a: A) => void, ms: number) => {
  let t: ReturnType<typeof setTimeout> | null = null;
  return (...a: A) => { if (t) clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
