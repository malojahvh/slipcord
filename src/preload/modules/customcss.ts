// Custom CSS: editor tab (Ctrl+S) and live reload of custom.css edited in an external editor
import { getSettings, h, ipc, Module, setStyle, updateSettings } from '../core';
import { registerTab, set } from '../settings/panel';
import { btn, hint, section, toggle } from '../settings/ui';
import { addShadowStyle, toast } from '../ui-host';

export const customCssModule: Module = {
  id: 'customCss',
  name: 'Свой CSS',
  enabled: (s) => s.modules.customCss,
  start(s) { setStyle('custom', s.theme.customCss); },
  update(s, prev) { if (s.theme.customCss !== prev.theme.customCss) setStyle('custom', s.theme.customCss); },
  stop() { setStyle('custom', null); },
};

// main has already saved it, just apply
let editor: HTMLTextAreaElement | null = null;
ipc.on('css:changed', (css: string) => {
  updateSettings((d) => { d.theme.customCss = css; }, false);
  if (editor && !editor.dataset.dirty) editor.value = css;
  toast('CSS обновлён из файла');
});

addShadowStyle(`
  textarea.code { box-sizing: border-box; width: 100%; min-height: 380px; resize: vertical; padding: 10px 12px; border-radius: 10px;
    background: rgba(0,0,0,.35); color: #e6e6f0; border: 1px solid rgba(255,255,255,.08); outline: none; tab-size: 2;
    font: 12.5px/1.5 "Cascadia Code", Consolas, "Courier New", monospace; white-space: pre; }
  textarea.code:focus { border-color: var(--acc); }
  .state { font-size: 12px; color: var(--muted); }
  .state.dirty { color: #f8c36b; }
`);

registerTab({
  id: 'css', title: 'CSS', order: 60,
  render() {
    const s = getSettings();
    const state = h('span', { class: 'state' }, 'Сохранено');
    const ta = h('textarea', { class: 'code', spellcheck: false, placeholder: '/* Ваш CSS. Ctrl+S — сохранить и применить */' }) as HTMLTextAreaElement;
    ta.value = s.theme.customCss;
    editor = ta;
    const markDirty = (d: boolean) => {
      if (d) ta.dataset.dirty = '1'; else delete ta.dataset.dirty;
      state.textContent = d ? 'Не сохранено (Ctrl+S)' : 'Сохранено';
      state.classList.toggle('dirty', d);
    };
    const save = () => {
      set((d) => { d.theme.customCss = ta.value; });
      markDirty(false);
      if (!getSettings().modules.customCss) toast('Сохранено, но модуль «Свой CSS» выключен');
    };
    ta.addEventListener('input', () => markDirty(true));
    ta.addEventListener('keydown', (e) => {
      if (e.ctrlKey && !e.shiftKey && e.code === 'KeyS') { e.preventDefault(); save(); return; }
      if (e.key === 'Tab') { // indent instead of moving focus
        e.preventDefault();
        const { selectionStart: a, selectionEnd: b } = ta;
        ta.setRangeText('  ', a, b, 'end');
        markDirty(true);
      }
    });
    return h('div', {},
      section('Свой CSS',
        toggle('Применять свой CSS', s.modules.customCss, (v) => set((d) => { d.modules.customCss = v; })),
        ta,
        h('div', { class: 'btns', style: { alignItems: 'center' } },
          btn('Сохранить и применить', save, 'pri'),
          btn('Открыть во внешнем редакторе', () => ipc.send('css:open-external')),
          state,
        ),
        hint('Ctrl+S — сохранить, изменения применяются сразу. Во внешнем редакторе (VS Code, Блокнот) — применяются при каждом сохранении файла. CSS хранится в текущей теме.'),
      ),
    );
  },
});
