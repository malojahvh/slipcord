interface Src { id: string; name: string; isScreen: boolean; thumb: string; icon: string; }
declare const picker: { sources(): Promise<Src[]>; choose(v: { id: string; audio: boolean } | null): void };

(async () => {
  const list = document.getElementById('list')!;
  const go = document.getElementById('go') as HTMLButtonElement;
  const audio = document.getElementById('audio') as HTMLInputElement;
  const sources = await picker.sources();
  let kind: 'screen' | 'window' = 'screen';
  let selected = '';

  const render = () => {
    list.textContent = '';
    sources.filter((s) => (kind === 'screen') === s.isScreen).forEach((s, i) => {
      const el = document.createElement('div');
      el.className = 'src' + (s.id === selected ? ' sel' : '');
      el.style.animationDelay = `${Math.min(i, 12) * 25}ms`;
      const t = document.createElement('img'); t.className = 't'; if (s.thumb) t.src = s.thumb;
      const n = document.createElement('div'); n.className = 'n';
      if (s.icon) { const ic = document.createElement('img'); ic.src = s.icon; n.append(ic); }
      n.append(document.createTextNode(s.name));
      el.append(t, n);
      el.onclick = () => { selected = s.id; go.disabled = false; render(); };
      el.ondblclick = () => picker.choose({ id: s.id, audio: audio.checked });
      list.append(el);
    });
  };

  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((b) => {
    b.onclick = () => {
      kind = b.dataset.k as 'screen' | 'window';
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === b));
      render();
    };
  });
  go.onclick = () => selected && picker.choose({ id: selected, audio: audio.checked });
  document.getElementById('cancel')!.onclick = () => picker.choose(null);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') picker.choose(null); if (e.key === 'Enter' && selected) go.click(); });
  render();
})();
