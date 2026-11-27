// One-off: download OFL fonts (latin + cyrillic) from Fontsource via jsDelivr into assets/fonts.
// node scripts/fetch-fonts.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

// [id, title, package, fileBase, variable]
const FONTS = [
  ['inter', 'Inter', '@fontsource-variable/inter', 'inter', true],
  ['manrope', 'Manrope', '@fontsource-variable/manrope', 'manrope', true],
  ['nunito', 'Nunito', '@fontsource-variable/nunito', 'nunito', true],
  ['rubik', 'Rubik', '@fontsource-variable/rubik', 'rubik', true],
  ['montserrat', 'Montserrat', '@fontsource-variable/montserrat', 'montserrat', true],
  ['comfortaa', 'Comfortaa', '@fontsource-variable/comfortaa', 'comfortaa', true],
  ['unbounded', 'Unbounded', '@fontsource-variable/unbounded', 'unbounded', true],
  ['jetbrains-mono', 'JetBrains Mono', '@fontsource-variable/jetbrains-mono', 'jetbrains-mono', true],
  ['pixelify', 'Pixelify Sans (пиксельный)', '@fontsource-variable/pixelify-sans', 'pixelify-sans', true],
  ['press-start', 'Press Start 2P (8-бит)', '@fontsource/press-start-2p', 'press-start-2p', false],
];
const SUBSETS = ['latin', 'cyrillic'];

mkdirSync('assets/fonts', { recursive: true });
const manifest = [];
for (const [id, title, pkg, base, variable] of FONTS) {
  const files = {};
  for (const sub of SUBSETS) {
    const name = variable ? `${base}-${sub}-wght-normal.woff2` : `${base}-${sub}-400-normal.woff2`;
    const url = `https://cdn.jsdelivr.net/npm/${pkg}/files/${name}`;
    const res = await fetch(url);
    if (!res.ok) { console.warn(`skip ${id}/${sub}: HTTP ${res.status}`); continue; }
    const buf = Buffer.from(await res.arrayBuffer());
    const out = `${id}-${sub}.woff2`;
    writeFileSync(`assets/fonts/${out}`, buf);
    files[sub] = out;
    console.log(`${out} ${(buf.length / 1024).toFixed(0)} KB`);
  }
  if (Object.keys(files).length) manifest.push({ id, title, variable, files });
}
writeFileSync('src/shared/fonts.json', JSON.stringify(manifest, null, 2));
console.log(`fonts: ${manifest.length}`);
