import * as esbuild from 'esbuild';
import { mkdirSync, copyFileSync, cpSync, readdirSync } from 'node:fs';

const dev = process.argv.includes('--dev');
const common = { bundle: true, sourcemap: dev ? 'inline' : false, logLevel: 'warning', legalComments: 'none' };

mkdirSync('dist', { recursive: true });

// main-world code (logger, notification hook), embedded into the preload as a string
const inject = await esbuild.build({
  ...common, entryPoints: ['src/inject/main-world.ts'], format: 'iife', platform: 'browser',
  target: 'chrome120', write: false, minify: !dev,
});
const injectSrc = inject.outputFiles[0].text;

// sandboxed preload can only require 'electron', so it is one bundle
await esbuild.build({
  ...common, entryPoints: ['src/preload/index.ts'], outfile: 'dist/preload.js', platform: 'node',
  format: 'cjs', target: 'chrome120', external: ['electron'],
  define: { __MAIN_WORLD_SRC__: JSON.stringify(injectSrc) },
});

await esbuild.build({
  ...common, entryPoints: ['src/picker/preload.ts'], outfile: 'dist/picker-preload.js', platform: 'node',
  format: 'cjs', target: 'chrome120', external: ['electron'],
});
await esbuild.build({
  ...common, entryPoints: ['src/picker/picker.ts'], outfile: 'dist/picker.js', platform: 'browser',
  format: 'iife', target: 'chrome120',
});
copyFileSync('src/picker/picker.html', 'dist/picker.html');
// fonts and other files shipped with the app, served as mdc-asset://builtin/...
cpSync('assets', 'dist/builtin', { recursive: true });

await esbuild.build({
  ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', platform: 'node',
  format: 'cjs', target: 'node22', external: ['electron', 'adm-zip'],
});

console.log('build ok:', readdirSync('dist').join(', '));
