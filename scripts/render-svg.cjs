// electron scripts/render-svg.cjs <in.svg> <out.png> [size]
// SVG -> PNG with alpha, rendered by Chromium's canvas.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');

const [input, output, sizeArg] = process.argv.slice(2).filter((a) => !a.startsWith('--') && a !== '.');
// size: "512" or "1600x448"
const [W, H] = (sizeArg || '512').split('x').map(Number);
const w = W, h = H || W;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  const svg = fs.readFileSync(input, 'utf8');
  const dataUrl = await win.webContents.executeJavaScript(`new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
      c.getContext('2d').drawImage(img, 0, 0, ${w}, ${h}); res(c.toDataURL('image/png')); };
    img.onerror = rej;
    img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(svg).toString('base64'))};
  })`);
  fs.writeFileSync(output, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log(`${output} ${w}x${h}`);
  app.quit();
});
