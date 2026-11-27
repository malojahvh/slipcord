// Settings panel (Ctrl+Shift+S or the gear). Every change applies immediately.
import { Settings } from '../../shared/types';
import { getSettings, h, ipc, moduleStatuses, retryModule, setStyle, startup, updateSettings } from '../core';
import { FONTS, fontFaceCss } from '../modules/colors';
import { addShadowStyle, getShadow, toast } from '../ui-host';
import { btn, colorPicker, hint, section, segmented, slider, textInput, toggle, UI_CSS } from './ui';
import { LOGO_SVG } from '../../shared/logo-svg';

export interface Tab { id: string; title: string; order: number; render(): Node; }
const tabs: Tab[] = [];
export function registerTab(t: Tab) { tabs.push(t); tabs.sort((a, b) => a.order - b.order); }

export const set = (fn: (s: Settings) => void) => updateSettings(fn);
const S = () => getSettings();

addShadowStyle(`
  .panel { --fg: #e9eaee; --muted: #9a9ca6; --acc: var(--mdc-accent-ui, #7c6cff);
    position: fixed; top: calc(var(--mdc-titlebar-h) + 10px); right: 10px; bottom: 10px; width: 430px;
    display: flex; flex-direction: column; pointer-events: auto; color: var(--fg);
    font: 14px/1.4 "gg sans","Segoe UI",system-ui,sans-serif;
    background: rgba(20,21,26,.82); backdrop-filter: blur(26px) saturate(1.3);
    border: 1px solid rgba(255,255,255,.08); border-radius: 16px; box-shadow: 0 18px 60px rgba(0,0,0,.5);
    opacity: 0; transform: translateX(24px) scale(.985); transform-origin: right center;
    transition: opacity .22s ease, transform .3s cubic-bezier(.2,.8,.2,1); will-change: transform, opacity; }
  .panel.open { opacity: 1; transform: none; }
  .panel.hidden { visibility: hidden; }
  .head { display: flex; align-items: center; gap: 10px; padding: 14px 16px 8px; }
  .head h2 { margin: 0; font-size: 16px; flex: 1; font-weight: 700; }
  .x { all: unset; width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; cursor: pointer; color: var(--muted);
    transition: transform .2s cubic-bezier(.2,.8,.2,1); }
  .x:hover { transform: rotate(90deg); color: var(--fg); }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 14px 10px; border-bottom: 1px solid rgba(255,255,255,.06); }
  .tab { all: unset; padding: 6px 10px; border-radius: 8px; font-size: 12.5px; color: var(--muted); cursor: pointer; position: relative; }
  .tab::before { content: ""; position: absolute; inset: 0; border-radius: inherit; background: rgba(255,255,255,.1); opacity: 0; transform: scale(.92);
    transition: opacity .18s ease, transform .22s cubic-bezier(.2,.8,.2,1); }
  .tab:hover::before { opacity: .6; transform: none; }
  .tab.on { color: var(--fg); }
  .tab.on::before { opacity: 1; transform: none; background: rgba(255,255,255,.12); }
  .body { flex: 1; overflow-y: auto; padding: 12px 14px 16px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.18) transparent; }
  .modst { display: flex; justify-content: space-between; align-items: center; font-size: 13px; padding: 4px 0; gap: 8px; }
  .modst .st { font-size: 12px; color: #6fdc8c; }
  .modst .st.off { color: var(--muted); }
  .modst .st.err { color: #ff7a7a; }
  .about { text-align: center; padding: 18px 8px; }
  .about .logo { width: 72px; height: 72px; margin: 0 auto 12px; filter: drop-shadow(0 10px 24px rgba(124,108,255,.35));
    animation: logo-in .6s cubic-bezier(.2,.8,.2,1) both; }
  .about .logo svg { width: 100%; height: 100%; display: block; }
  @keyframes logo-in { from { opacity: 0; transform: scale(.8) rotate(-8deg); } to { opacity: 1; transform: none; } }
  .about a { color: var(--acc); cursor: pointer; text-decoration: none; }
  .fonts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0 6px; }
  .font { all: unset; box-sizing: border-box; padding: 10px 10px; border-radius: 10px; font-size: 13.5px; cursor: pointer;
    background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.06); color: var(--fg); white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; transition: transform .18s cubic-bezier(.2,.8,.2,1); }
  .font:hover { transform: translateY(-2px); }
  .font:active { transform: scale(.97); }
  .font.on { border-color: var(--acc); background: rgb(from var(--acc) r g b / .16); }
  ${UI_CSS}
`);

let panel: HTMLDivElement | null = null;
let body: HTMLDivElement | null = null;
let tabBar: HTMLDivElement | null = null;
let activeTab = 'background';
let isOpen = false;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

function build() {
  body = h('div', { class: 'body' });
  tabBar = h('div', { class: 'tabs' });
  const close = h('button', { class: 'x', title: 'Закрыть (Esc)' }, '✕');
  close.addEventListener('click', () => closePanel());
  panel = h('div', { class: 'panel hidden' }, h('div', { class: 'head' }, h('h2', {}, 'Оформление'), close), tabBar, body);
  // keep keystrokes away from Discord, it grabs typing for the chat box
  for (const ev of ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut']) {
    panel.addEventListener(ev, (e) => {
      if (ev === 'keydown' && (e as KeyboardEvent).key === 'Escape') { closePanel(); e.preventDefault(); }
      e.stopPropagation();
    });
  }
  getShadow((s) => s.appendChild(panel!));
}

function renderTabs() {
  if (!tabBar) return;
  tabBar.replaceChildren(...tabs.map((t) => {
    const b = h('button', { class: 'tab' + (t.id === activeTab ? ' on' : '') }, t.title);
    b.addEventListener('click', () => { activeTab = t.id; renderTabs(); renderBody(); });
    return b;
  }));
}

function renderBody() {
  if (!body) return;
  const t = tabs.find((x) => x.id === activeTab) ?? tabs[0];
  try {
    body.replaceChildren(t.render());
  } catch (e) {
    body.replaceChildren(h('div', { class: 'hint' }, `Ошибка вкладки: ${(e as Error).message}`));
  }
  body.scrollTop = 0;
}

export function openPanel(tab?: string) {
  if (!panel) build();
  if (tab) activeTab = tab;
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  renderTabs();
  renderBody();
  panel!.classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => panel!.classList.add('open')));
  isOpen = true;
}

export function closePanel() {
  if (!panel || !isOpen) return;
  isOpen = false;
  panel.classList.remove('open');
  hideTimer = setTimeout(() => panel?.classList.add('hidden'), 320);
}

export function togglePanel() { if (isOpen) closePanel(); else openPanel(); }
export const isPanelOpen = () => isOpen;
export function refreshPanel() { if (isOpen) renderBody(); }


registerTab({
  id: 'background', title: 'Фон', order: 10,
  render() {
    const s = S();
    const b = s.theme.background;
    const name = h('div', { class: 'hint' }, b.asset ? `Файл: ${b.type === 'video' ? 'видео' : 'картинка'} (${b.asset})` : 'Фон не выбран');
    return h('div', {},
      section('Фон окна',
        toggle('Свой фон', s.modules.background, (v) => set((d) => { d.modules.background = v; })),
        name,
        h('div', { class: 'btns' },
          btn('Выбрать картинку, GIF или видео…', async () => {
            const r = await ipc.invoke<{ name: string; type: 'image' | 'video' } | null>('asset:pick', 'background');
            if (!r) return;
            set((d) => { d.theme.background.asset = r.name; d.theme.background.type = r.type; d.modules.background = true; });
            refreshPanel();
          }, 'pri'),
          btn('Убрать', () => { set((d) => { d.theme.background.asset = ''; d.theme.background.type = 'none'; }); refreshPanel(); }),
        ),
        hint('Поддерживаются PNG, JPG, GIF, WEBP, MP4, WEBM. Видео без звука, на паузе, когда окно свёрнуто.'),
      ),
      section('Настройка',
        slider('Затемнение', b.dim, 0, 90, '%', (v) => set((d) => { d.theme.background.dim = v; })),
        slider('Размытие', b.blur, 0, 40, 'px', (v) => set((d) => { d.theme.background.blur = v; })),
        slider('Масштаб', b.scale, 100, 200, '%', (v) => set((d) => { d.theme.background.scale = v; })),
      ),
    );
  },
});

registerTab({
  id: 'glass', title: 'Стекло', order: 20,
  render() {
    const s = S();
    return h('div', {},
      section('Стеклянные панели',
        toggle('Полупрозрачные панели', s.modules.glass, (v) => set((d) => { d.modules.glass = v; }),
          'Список серверов, каналов и чат становятся прозрачными с размытием'),
        slider('Непрозрачность панелей', s.theme.glass.opacity, 0, 100, '%', (v) => set((d) => { d.theme.glass.opacity = v; })),
        slider('Размытие за панелями', s.theme.glass.blur, 0, 40, 'px', (v) => set((d) => { d.theme.glass.blur = v; })),
        hint('Сильное размытие на большом экране нагружает видеокарту. Если окно тормозит — уменьшите размытие.'),
      ),
    );
  },
});

registerTab({
  id: 'colors', title: 'Цвета', order: 30,
  render() {
    const s = S();
    const c = s.theme.colors;
    return h('div', {},
      section('Цвета',
        toggle('Свои цвета, скругления и шрифт', s.modules.colors, (v) => set((d) => { d.modules.colors = v; })),
        colorPicker('Акцентный цвет', c.accent, '#7c6cff', (v) => set((d) => { d.theme.colors.accent = v; })),
        colorPicker('Цвет текста', c.text, '#e3e5e8', (v) => set((d) => { d.theme.colors.text = v; })),
        slider('Скругление углов', c.radius, 0, 24, 'px', (v) => set((d) => { d.theme.colors.radius = v; })),
      ),
      hint('Шрифт выбирается на вкладке «Шрифты».'),
    );
  },
});

registerTab({
  id: 'fonts', title: 'Шрифты', order: 32,
  render() {
    const s = S();
    const c = s.theme.colors;
    const fontInfo = h('div', { class: 'hint' }, c.fontAsset ? `Загружен свой шрифт: ${c.fontAsset}` : '');
    // @font-face for previews must live in the document, shadow-scoped ones are ignored
    setStyle('font-previews', FONTS.map(fontFaceCss).join('\n'));
    const current = c.fontAsset ? 'file' : c.fontPreset || (c.fontFamily ? 'system' : '');
    const chip = (id: string, title: string, family: string) => {
      const b = h('button', { class: 'font' + (current === id ? ' on' : ''), style: { fontFamily: family } }, title);
      b.addEventListener('click', () => {
        set((d) => { d.theme.colors.fontPreset = id; d.theme.colors.fontAsset = ''; d.theme.colors.fontFamily = ''; d.modules.colors = true; });
        refreshPanel();
      });
      return b;
    };
    const fontGrid = h('div', { class: 'fonts' },
      chip('', 'Как в Discord', '"gg sans", sans-serif'),
      ...FONTS.map((f) => chip(f.id, f.title, `"Slipcord ${f.id}", sans-serif`)));
    return h('div', {},
      section('Шрифт',
        fontGrid,
        hint('Шрифты встроены в Slipcord и работают без интернета. Нажмите — шрифт сразу поменяется.'),
      ),
      section('Свой шрифт',
        textInput(c.fontFamily, 'Шрифт из Windows, например: Segoe UI', (v) => set((d) => { d.theme.colors.fontFamily = v; d.theme.colors.fontPreset = ''; d.theme.colors.fontAsset = ''; })),
        fontInfo,
        h('div', { class: 'btns' },
          btn('Загрузить .ttf / .otf…', async () => {
            const r = await ipc.invoke<{ name: string } | null>('asset:pick', 'font');
            if (!r) return;
            set((d) => { d.theme.colors.fontAsset = r.name; d.theme.colors.fontPreset = ''; });
            refreshPanel();
          }),
        ),
      ),
    );
  },
});

registerTab({
  id: 'animations', title: 'Анимации', order: 40,
  render() {
    const s = S();
    return h('div', {},
      section('Анимации',
        toggle('Плавные анимации', s.modules.animations, (v) => set((d) => { d.modules.animations = v; }),
          'Наведение на серверы и каналы, открытие каналов, новые сообщения, меню и подсказки'),
        toggle('Уменьшить анимации', s.reduceMotion, (v) => set((d) => { d.reduceMotion = v; }),
          'Без движения: только короткое плавное появление. Действует и на это меню'),
      ),
      section('Производительность',
        toggle('Режим производительности', s.fx.perf, (v) => set((d) => { d.fx.perf = v; }),
          'Без размытия под панелями и без каскада сообщений и списков. Включите, если переключение чатов подтормаживает'),
      ),
      section('Эффекты',
        toggle('Сообщения появляются каскадом', s.fx.scrollReveal, (v) => set((d) => { d.fx.scrollReveal = v; }),
          'При входе в чат и при прокрутке переписки'),
        toggle('Анимация отправки', s.fx.sendFx, (v) => set((d) => { d.fx.sendFx = v; }),
          'Поле ввода вспыхивает, ваше сообщение вылетает снизу'),
        toggle('Волна от кликов по фону', s.fx.ripple, (v) => set((d) => { d.fx.ripple = v; })),
        toggle('Фон двигается за мышкой', s.fx.parallax, (v) => set((d) => { d.fx.parallax = v; }),
          'Для живых фонов встроенных тем'),
        hint('Анимируются только transform и opacity — это считает видеокарта, поэтому без рывков. Встроенные анимации Discord включаются при следующем запуске.'),
      ),
    );
  },
});

registerTab({
  id: 'app', title: 'Приложение', order: 80,
  render() {
    const s = S();
    const mods = h('div', {});
    const paintMods = () => {
      mods.replaceChildren(...moduleStatuses().map((m) => {
        const st = m.error ? h('span', { class: 'st err', title: m.error }, 'ошибка') : m.running ? h('span', { class: 'st' }, 'работает') : h('span', { class: 'st off' }, 'выключен');
        const row = h('div', { class: 'modst' }, h('span', {}, m.name), h('span', {}, st));
        if (m.error) row.append(btn('Перезапустить', () => { retryModule(m.id); paintMods(); }));
        return row;
      }));
    };
    paintMods();
    return h('div', {},
      section('Окно',
        toggle('Сворачивать в трей при закрытии', s.app.closeToTray, (v) => set((d) => { d.app.closeToTray = v; })),
        toggle('Запускать вместе с Windows', s.app.autostart, (v) => set((d) => { d.app.autostart = v; }),
          startup.dev ? 'В режиме разработки не применяется' : undefined),
        toggle('Запускать свёрнутым в трей', s.app.startMinimized, (v) => set((d) => { d.app.startMinimized = v; }), 'Только при автозапуске'),
      ),
      section('Модули', mods,
        hint('Если модуль сломался после обновления Discord, он выключается сам, остальное работает. Подробности — в логах.')),
      section('Диагностика',
        h('div', { class: 'btns' },
          btn('Открыть логи', () => ipc.send('logs:open')),
          btn('Перезапустить Slipcord', () => ipc.send('app:restart')),
        ),
        hint('DevTools: F12 или Ctrl+Shift+I. Безопасный режим также включается, если держать Shift при запуске.'),
      ),
    );
  },
});

registerTab({
  id: 'about', title: 'О программе', order: 90,
  render() {
    const tg = h('a', {}, 't.me/maloja_codes');
    tg.addEventListener('click', () => ipc.send('link:open', 'https://t.me/maloja_codes'));
    const logo = h('div', { class: 'logo' });
    logo.innerHTML = LOGO_SVG;
    return h('div', { class: 'about' },
      logo,
      h('div', { style: { fontSize: '18px', fontWeight: '700' } }, 'Slipcord'),
      h('div', { class: 'hint' }, 'Клиент для Discord от создателя Slipstream'),
      h('div', { class: 'hint' }, `Версия ${startup.version}`),
      h('div', { style: { marginTop: '14px' } }, 'Автор: ', h('b', {}, 'malojajjj')),
      h('div', { style: { marginTop: '6px' } }, 'Telegram: ', tg),
      h('div', { class: 'hint', style: { marginTop: '18px' } },
        'Клиент только меняет внешний вид discord.com. Никакой автоматизации аккаунта.'),
    );
  },
});
