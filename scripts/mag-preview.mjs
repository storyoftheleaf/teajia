#!/usr/bin/env node
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { mayServePrivatePreview, photoTypes, readPrivatePreviewSnapshot } from './mag-private-preview.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const [directory] = process.argv.slice(2);
if (!directory) throw new Error('Usage: node scripts/mag-preview.mjs <preview directory>');

const snapshot = readPrivatePreviewSnapshot(directory);
const { piece, frame, story, photos } = snapshot;
const edition = JSON.stringify({ piece, frame, story });
const bundle = await build({
  root: repo,
  configFile: false,
  envFile: false,
  publicDir: false,
  logLevel: 'error',
  resolve: { alias: { '@': path.join(repo, 'src') } },
  esbuild: { jsx: 'automatic' },
  build: {
    write: false,
    rollupOptions: { input: path.join(repo, 'scripts/mag-preview/index.html') },
  },
});
const files = new Map(bundle.output.map((file) => [
  file.fileName === 'scripts/mag-preview/index.html' ? '/' : '/' + file.fileName,
  file.type === 'asset' ? file.source : file.code,
]));
const types = { css: 'text/css', js: 'text/javascript', woff2: 'font/woff2' };
const fontDir = path.join(repo, 'public/fonts');
for (const font of fs.readdirSync(fontDir)) {
  if (font === 'fonts.css' || font.endsWith('.woff2')) files.set('/fonts/' + font, fs.readFileSync(path.join(fontDir, font)));
}

const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'",
    "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
  ].join('; '));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' || req.headers.host !== `127.0.0.1:${server.address().port}`) {
    res.writeHead(403).end();
    return;
  }
  let url;
  try {
    url = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if ((url === '/edition.json' || url.startsWith('/photos/')) &&
      !mayServePrivatePreview(directory, snapshot)) {
    res.writeHead(403).end();
    return;
  }
  const extension = path.extname(url).slice(1).toLowerCase();
  const photo = url.slice('/photos/'.length);
  if (files.has(url)) {
    res.writeHead(200, { 'Content-Type': url === '/' ? 'text/html' : types[extension] }).end(files.get(url));
  } else if (url === '/edition.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(edition);
  } else if (url.startsWith('/photos/') && Object.hasOwn(photos, photo) && Object.hasOwn(photoTypes, extension)) {
    res.writeHead(200, { 'Content-Type': photoTypes[extension] }).end(Buffer.from(photos[photo], 'base64'));
  } else {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}`);
});
