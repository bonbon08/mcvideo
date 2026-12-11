// Steuert headless Chrome: lokaler Webserver + Seite mit der Three.js-Engine, Bild für Bild.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { ROOT, CACHE_DIR } from './paths.js';

const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
const ALLOWED = ['/web/', '/node_modules/three/'];

let server = null, port = 0;

function startServer() {
  if (server) return Promise.resolve(port);
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = null;
      if (url.startsWith('/pack/')) {
        const [, , hash, ...rest] = url.split('/');
        file = path.join(CACHE_DIR, 'pack', hash.replace(/[^a-z0-9]/gi, ''), 'block', path.basename(rest.join('/')));
      } else if (ALLOWED.some((p) => url.startsWith(p))) file = path.join(ROOT, path.normalize(url));
      if (!file || !file.startsWith(ROOT) && !file.startsWith(CACHE_DIR)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolve(port);
    });
  });
}

const CHROME_CANDIDATES = [process.env.MCVIDEO_CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);

let browser = null;

async function getBrowser() {
  if (browser && browser.connected) return browser;
  const exe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!exe) throw new Error('Kein Chrome/Chromium gefunden. Setze MCVIDEO_CHROME auf den Pfad.');
  browser = await puppeteer.launch({
    executablePath: exe,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=vulkan', '--enable-features=Vulkan', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--hide-scrollbars', '--mute-audio'],
  });
  return browser;
}

export async function closeBrowser() {
  if (browser) await browser.close().catch(() => {});
  browser = null;
  if (server) { server.close(); server = null; }
}

export async function openRenderer(timeline) {
  const p = await startServer();
  const b = await getBrowser();
  const page = await b.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await page.setViewport({ width: Math.min(timeline.width, 1920), height: Math.min(timeline.height, 1920) });
  await page.goto(`http://127.0.0.1:${p}/web/index.html`, { waitUntil: 'load' });
  try {
    await page.waitForFunction('window.MC && window.MC.init', { timeout: 20000 });
  } catch {
    throw new Error('Renderer-Seite nicht geladen: ' + logs.join(' | '));
  }
  const info = await page.evaluate((tl) => window.MC.init(tl), timeline);
  return {
    info,
    logs,
    async frame(t, { format = 'jpeg', quality = 0.9 } = {}) {
      const url = await page.evaluate((t, q, f) => window.MC.frame(t, q, f), t, quality, format);
      return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    },
    async debug() { return page.evaluate(() => window.MC.debug()); },
    async close() { await page.close().catch(() => {}); },
  };
}
