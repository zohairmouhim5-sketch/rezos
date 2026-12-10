import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', target: 'safari15', outfile: 'dist/app.js' });
writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replaceAll('__BUILD__', Date.now().toString(36)));
console.log('build ok -> dist/');
