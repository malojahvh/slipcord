import { h } from '../core';

export const UI_CSS = `
  .row { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 4px 0; }
  .row .lbl { flex: 1; color: var(--fg); font-size: 13.5px; }
  .row .lbl small { display: block; color: var(--muted); font-size: 12px; margin-top: 2px; }
  .sec { margin: 4px 0 14px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,.035);
    border: 1px solid rgba(255,255,255,.05); animation: sec-in .32s cubic-bezier(.2,.8,.2,1) both; }
  .sec h3 { margin: 0 0 8px; font-size: 11.5px; letter-spacing: .6px; text-transform: uppercase; color: var(--muted); font-weight: 700; }
  @keyframes sec-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

  .sw { position: relative; width: 38px; height: 22px; flex: none; cursor: pointer; }
  .sw input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .sw .tr { position: absolute; inset: 0; border-radius: 11px; background: rgba(255,255,255,.14); overflow: hidden; }
  .sw .tr::before { content: ""; position: absolute; inset: 0; background: var(--acc); opacity: 0; transition: opacity .2s ease; }
  .sw .kn { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
    box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .22s cubic-bezier(.3,1.4,.5,1); will-change: transform; }
  .sw input:checked ~ .tr::before { opacity: 1; }
  .sw input:checked ~ .kn { transform: translateX(16px); }
  .sw input:focus-visible ~ .tr { outline: 2px solid var(--acc); outline-offset: 2px; }

  .sl { display: grid; grid-template-columns: 1fr 52px; gap: 4px 10px; align-items: center; margin: 6px 0 10px; }
  .sl .lbl { grid-column: 1 / 3; font-size: 13px; color: var(--fg); display: flex; justify-content: space-between; }
  .sl .lbl span { color: var(--muted); font-variant-numeric: tabular-nums; }
  input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 22px; background: transparent; grid-column: 1 / 3; margin: 0; }
  input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
    background: linear-gradient(to right, var(--acc) var(--p, 50%), rgba(255,255,255,.14) var(--p, 50%)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; margin-top: -6px;
    background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); transition: transform .15s ease; }
  input[type=range]:active::-webkit-slider-thumb { transform: scale(1.2); }

  .btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    padding: 7px 12px; border-radius: 8px; background: rgba(255,255,255,.08); color: var(--fg); font-size: 13px;
    cursor: pointer; transition: transform .15s ease, opacity .15s ease; position: relative; white-space: nowrap; }
  .btn::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: rgba(255,255,255,.08); opacity: 0; transition: opacity .15s ease; }
  .btn:hover::after { opacity: 1; }
  .btn:active { transform: scale(.97); }
  .btn.pri { background: var(--acc); color: #fff; }
  .btn.dng { background: rgba(240,71,71,.18); color: #ff8a8a; }
  .btn:disabled, .btn[disabled] { opacity: .45; pointer-events: none; }
  .btns { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0; }

  .seg { display: inline-flex; background: rgba(255,255,255,.06); border-radius: 9px; padding: 3px; gap: 2px; }
  .seg button { all: unset; padding: 5px 11px; border-radius: 7px; font-size: 12.5px; color: var(--muted); cursor: pointer; transition: opacity .15s; }
  .seg button.on { background: rgba(255,255,255,.12); color: var(--fg); }

  .color { display: flex; align-items: center; gap: 8px; }
  .color input[type=color] { -webkit-appearance: none; appearance: none; width: 30px; height: 30px; border: 0; padding: 0; background: none; cursor: pointer; }
  .color input[type=color]::-webkit-color-swatch-wrapper { padding: 0; }
  .color input[type=color]::-webkit-color-swatch { border: 2px solid rgba(255,255,255,.2); border-radius: 50%; }
  .color .def { font-size: 12px; color: var(--muted); }

  input.txt, select.txt { all: unset; box-sizing: border-box; width: 100%; padding: 8px 10px; border-radius: 8px;
    background: rgba(0,0,0,.28); color: var(--fg); font-size: 13px; border: 1px solid rgba(255,255,255,.07); }
  input.txt:focus { border-color: var(--acc); }
  .hint { color: var(--muted); font-size: 12px; line-height: 1.45; margin: 4px 0 8px; }
`;

export function section(title: string, ...children: (Node | null | false)[]) {
  return h('div', { class: 'sec' }, h('h3', {}, title), ...children);
}

export function toggle(label: string, value: boolean, onChange: (v: boolean) => void, hint?: string) {
  const input = h('input', { type: 'checkbox', checked: value });
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'row' },
    h('div', { class: 'lbl' }, label, hint ? h('small', {}, hint) : null),
    h('span', { class: 'sw' }, input, h('span', { class: 'tr' }), h('span', { class: 'kn' })));
}

export function slider(label: string, value: number, min: number, max: number, unit: string, onInput: (v: number) => void, step = 1) {
  const out = h('span', {}, `${value}${unit}`);
  const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
  const paint = () => input.style.setProperty('--p', `${((Number(input.value) - min) / (max - min)) * 100}%`);
  paint();
  input.addEventListener('input', () => {
    out.textContent = `${input.value}${unit}`;
    paint();
    onInput(Number(input.value));
  });
  return h('div', { class: 'sl' }, h('div', { class: 'lbl' }, label, out), input);
}

export function btn(label: string, onClick: () => void, kind: '' | 'pri' | 'dng' = '') {
  const b = h('button', { class: `btn ${kind}` }, label);
  b.addEventListener('click', onClick);
  return b;
}

export function segmented<T extends string>(options: [T, string][], value: T, onChange: (v: T) => void) {
  const box = h('div', { class: 'seg' });
  for (const [v, text] of options) {
    const b = h('button', { class: v === value ? 'on' : '' }, text);
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      onChange(v);
    });
    box.append(b);
  }
  return box;
}

export function colorPicker(label: string, value: string, fallback: string, onInput: (v: string) => void) {
  const input = h('input', { type: 'color', value: value || fallback });
  const def = h('span', { class: 'def' }, value ? value : 'как в Discord');
  input.addEventListener('input', () => { def.textContent = input.value; onInput(input.value); });
  const reset = btn('Сбросить', () => { input.value = fallback; def.textContent = 'как в Discord'; onInput(''); });
  return h('div', { class: 'row' }, h('div', { class: 'lbl' }, label), h('div', { class: 'color' }, def, input, reset));
}

export function textInput(value: string, placeholder: string, onChange: (v: string) => void) {
  const input = h('input', { class: 'txt', value, placeholder });
  input.addEventListener('change', () => onChange(input.value));
  return input;
}

export const hint = (text: string) => h('div', { class: 'hint' }, text);
