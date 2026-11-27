import { Theme, ThemeListItem } from '../../shared/types';
import { getSettings, h, ipc } from '../core';
import { addShadowStyle, toast } from '../ui-host';
import { refreshPanel, registerTab, set } from './panel';
import { btn, hint, section, textInput } from './ui';

addShadowStyle(`
  .tcards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 4px 0 8px; }
  .tcard { all: unset; cursor: pointer; border-radius: 12px; overflow: hidden; background: rgba(255,255,255,.04);
    border: 1px solid rgba(255,255,255,.07); animation: sec-in .35s cubic-bezier(.2,.8,.2,1) both;
    transition: transform .22s cubic-bezier(.2,.8,.2,1); }
  .tcard:hover { transform: translateY(-3px); }
  .tcard:active { transform: scale(.97); }
  .tcard.on { border-color: var(--acc); box-shadow: 0 0 0 1px var(--acc); }
  .tprev { height: 64px; }
  .tname { padding: 7px 10px 8px; font-size: 13px; color: var(--fg); }
`);

export async function applyTheme(id: string) {
  const t = await ipc.invoke<Theme | null>('themes:load', id);
  if (!t) { toast('Тема не найдена', 'err'); return; }
  set((d) => {
    d.theme = t;
    d.activeThemeId = t.id;
    // a theme is useless with its parts switched off
    Object.assign(d.modules, { background: true, glass: true, colors: true, customCss: true });
  });
  refreshPanel();
  toast(`Тема «${t.name}» применена`);
}

// static previews for the built-in theme cards (the real scenes are animated)
const PREVIEW: Record<string, string> = {
  default: 'linear-gradient(135deg, #2b2d31, #1e1f22)',
  'builtin-slipstream': 'radial-gradient(circle at 0 0, transparent 22px, #fff 23px, transparent 24px, transparent 32px, #fff 33px, transparent 34px, transparent 42px, #ddd 43px, transparent 44px), radial-gradient(circle at 100% 100%, transparent 22px, #fff 23px, transparent 24px, transparent 32px, #fff 33px, transparent 34px, transparent 42px, #ddd 43px, transparent 44px), #000',
  'builtin-liquid': 'radial-gradient(circle at 20% 30%, #3d7bff 0, transparent 55%), radial-gradient(circle at 80% 30%, #a24dff 0, transparent 55%), radial-gradient(circle at 55% 90%, #ff5fa2 0, transparent 55%), #0b1030',
  'builtin-sakura': 'radial-gradient(circle at 78% 30%, #fff0f5 0 10%, transparent 30%), linear-gradient(180deg, #2a1838, #5a2d55 45%, #c8668a 80%, #f3a6b8)',
  'builtin-aurora': 'radial-gradient(70% 40% at 50% 30%, rgba(64,255,190,.7), transparent 70%), radial-gradient(60% 30% at 40% 45%, rgba(150,70,255,.5), transparent 70%), linear-gradient(180deg, #030712, #0a2a33)',
  'builtin-midnight': 'radial-gradient(120% 80% at 50% 0%, #1a2452, #0a0f26 60%, #04060f)',
  'builtin-neon': 'radial-gradient(circle at 50% 45%, #ff8a3d 0 14%, transparent 15%), linear-gradient(180deg, #0c0221, #2b0a4a 50%, #5c1068 62%, #120226 63%), repeating-linear-gradient(90deg, rgba(255,62,242,.6) 0 1px, transparent 1px 18px)',
  'builtin-pixel': 'linear-gradient(180deg, transparent 62%, #1a1440 62% 72%, #0e0b26 72%), radial-gradient(circle at 80% 25%, #f5e6a8 0 7%, transparent 8%), linear-gradient(180deg, #120f2e, #3a2a6a)',
};

// from the tray menu
ipc.on('themes:apply', (id: string) => { applyTheme(id); });

registerTab({
  id: 'themes', title: 'Темы', order: 55,
  render() {
    const s = getSettings();
    const list = h('div', {}, h('div', { class: 'hint' }, 'Загрузка…'));
    const cards = h('div', { class: 'tcards' });
    let name = s.theme.name;

    ipc.invoke<ThemeListItem[]>('themes:list').then((items) => {
      cards.replaceChildren(...items.filter((t) => t.builtin).map((t, i) => {
        const active = t.id === getSettings().activeThemeId;
        const card = h('button', { class: 'tcard' + (active ? ' on' : ''), style: { animationDelay: `${i * 40}ms` } },
          h('div', { class: 'tprev', style: { background: PREVIEW[t.id] ?? PREVIEW.default } }),
          h('div', { class: 'tname' }, t.name));
        card.addEventListener('click', () => applyTheme(t.id));
        return card;
      }));
      const mine = items.filter((t) => !t.builtin);
      if (!mine.length) { list.replaceChildren(h('div', { class: 'hint' }, 'Пока нет. Настройте оформление и нажмите «Сохранить как тему».')); return; }
      list.replaceChildren(...mine.map((t) => {
        const active = t.id === getSettings().activeThemeId;
        const row = h('div', { class: 'modst' },
          h('span', { style: { fontWeight: active ? '700' : '400' } }, (active ? '● ' : '') + t.name),
          h('span', { class: 'btns', style: { margin: '0' } },
            btn(active ? 'Заново' : 'Применить', () => applyTheme(t.id), active ? '' : 'pri'),
            btn('Экспорт', async () => {
              const theme = await ipc.invoke<Theme | null>('themes:load', t.id);
              if (!theme) return;
              const p = await ipc.invoke<string | null>('themes:export', theme);
              if (p) toast('Тема сохранена в файл');
            }),
            btn('✕', async () => {
              if (!confirm(`Удалить тему «${t.name}»?`)) return;
              await ipc.invoke('themes:delete', t.id);
              refreshPanel();
            }, 'dng'),
          ),
        );
        return row;
      }));
    });

    const saveCurrent = async (asNew: boolean) => {
      const cur = structuredClone(getSettings().theme);
      cur.name = name.trim() || 'Моя тема';
      if (asNew || cur.id === 'default' || cur.id.startsWith('builtin-')) cur.id = '';
      const saved = await ipc.invoke<Theme | null>('themes:save', cur);
      if (!saved) return;
      set((d) => { d.theme = saved; d.activeThemeId = saved.id; });
      toast(`Тема «${saved.name}» сохранена`);
      refreshPanel();
    };

    const builtinActive = s.activeThemeId === 'default' || s.activeThemeId.startsWith('builtin-');
    return h('div', {},
      section('Встроенные темы', cards,
        hint('Клик — тема применяется сразу. Переключать можно и из меню значка в трее.')),
      section('Текущее оформление',
        textInput(s.theme.name, 'Название темы', (v) => { name = v; }),
        h('div', { class: 'btns' },
          btn(builtinActive ? 'Сохранить как свою тему' : 'Сохранить', () => saveCurrent(false), 'pri'),
          builtinActive ? null : btn('Сохранить как новую', () => saveCurrent(true)),
        ),
        hint('Тема — это фон, стекло, цвета, шрифт и свой CSS вместе. Взяли встроенную, подкрутили — сохраните как свою.'),
      ),
      section('Мои темы', list),
      section('Импорт',
        h('div', { class: 'btns' },
          btn('Импортировать тему…', async () => {
            const r = await ipc.invoke<Theme | { error: string } | null>('themes:import');
            if (!r) return;
            if ('error' in r) { toast(`Не получилось: ${r.error}`, 'err', 6000); return; }
            toast(`Импортирована тема «${r.name}»`);
            refreshPanel();
          }, 'pri'),
          btn('Каталог тем BetterDiscord ↗', () => ipc.send('link:open', 'https://betterdiscord.app/themes')),
        ),
        hint('Поддерживаются: .zip (экспорт из этого клиента, с фоном и шрифтом), .json и CSS-темы BetterDiscord (.theme.css). Ссылки @import в BD-темах скачиваются и встраиваются в тему.'),
      ),
    );
  },
});
