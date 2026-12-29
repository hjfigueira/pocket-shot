import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { Store } from './store.js';
import type { Hub } from './hub.js';
import { config } from './config.js';
import { RateLimiter } from './limiter.js';
import { checkHealth } from './health.js';
import { headTags, PUBLIC_PAGES, robotsTxt, sitemapXml, type PublicPage } from './seo.js';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

/**
 * Sent with every response. The CSP allows only this origin plus Google Fonts, and no inline script or style.
 * 'wasm-unsafe-eval' lets the 3D dice physics (rapier, WebAssembly) run; JavaScript eval stays blocked.
 */
const SECURITY_HEADERS = {
  'content-security-policy': [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

export interface HttpOptions {
  /** Reverse proxies trusted to append to X-Forwarded-For. */
  trustProxy?: number;
  allowedOrigins?: string[];
  /** Dev only: client dev server URL for the health check (see config.clientUrl). */
  clientUrl?: string;
  /** The site's public address (see config.publicUrl). */
  publicUrl?: string;
}

/**
 * The client's IP. With N trusted proxies, the right-most N addresses of X-Forwarded-For were written by
 * them, so the client is the one before those; anything further left is client-supplied and ignored.
 */
export function clientIp(req: IncomingMessage, trustProxy: number): string {
  const socket = req.socket.remoteAddress ?? '?';
  if (trustProxy <= 0) return socket;
  const hops = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const chain = [...hops, socket];
  return chain[Math.max(0, chain.length - 1 - trustProxy)] ?? socket;
}

/** Browsers always send Origin on a WebSocket upgrade; it must be this site (or an allowed extra origin). */
function originAllowed(req: IncomingMessage, allowed: string[]): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // not a browser (tests, CLI); browsers cannot omit it
  if (allowed.includes(origin)) return true;
  try {
    const host = (String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0] ?? '').trim();
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function createHttpServer(store: Store, hub: Hub, staticDirIn: string, opts: HttpOptions = {}) {
  // absolute and in the platform's separators, so the containment check below compares like with like
  const staticDir = resolve(staticDirIn);
  const trustProxy = opts.trustProxy ?? config.trustProxy;
  const allowedOrigins = opts.allowedOrigins ?? config.allowedOrigins;
  const clientUrl = 'clientUrl' in opts ? opts.clientUrl : config.clientUrl;
  const publicUrl = 'publicUrl' in opts ? opts.publicUrl : config.publicUrl;
  const creations = new RateLimiter(config.roomsPerMinute, 60_000);

  const text = (res: ServerResponse, type: string, body: string) => {
    res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': 'no-cache' });
    res.end(body);
  };

  /** An HTML page. Only a public one may show up in search results: a room link is private to its group. */
  const servePage = (res: ServerResponse, file: string, page?: PublicPage) => {
    let html = readFileSync(file, 'utf8');
    if (publicUrl) html = html.replace('</head>', `${headTags(publicUrl, page)}\n</head>`);
    if (!page) res.setHeader('x-robots-tag', 'noindex');
    text(res, 'text/html; charset=utf-8', html);
  };

  const serveStatic = (req: IncomingMessage, res: ServerResponse) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      res.writeHead(400, SECURITY_HEADERS);
      return res.end('Bad request');
    }
    if (path.includes('\0')) {
      res.writeHead(400, SECURITY_HEADERS);
      return res.end('Bad request');
    }
    const page = PUBLIC_PAGES.find((p) => p.path === path);
    path = normalize(path).replace(/^(\.\.[/\\])+/, '');
    let file = join(staticDir, page?.file ?? path);
    const isAsset =
      file.startsWith(staticDir + sep) &&
      extname(file) !== '.html' &&
      existsSync(file) &&
      !statSync(file).isDirectory();
    // a public page answers only at its own address; every other address is the app's (room links, unknown ones)
    if (!page && !isAsset) file = join(staticDir, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404, SECURITY_HEADERS);
      return res.end('Not found');
    }
    if (!isAsset) {
      servePage(res, file, page);
      return;
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const immutable = /\/assets\//.test(file);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': type,
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  };

  const handle = (req: IncomingMessage, res: ServerResponse) => {
    const url = (req.url ?? '/').split('?')[0] ?? '/';
    // 200 with every part true when server, database and client are all up; 503 otherwise
    if ((url === '/healthz' || url === '/api/health') && (req.method === 'GET' || req.method === 'HEAD')) {
      checkHealth({ store, hub, staticDir, clientUrl })
        .then((h) => json(res, h.ok ? 200 : 503, h))
        .catch(() => json(res, 503, { ok: false }));
      return;
    }
    if (url === '/api/rooms' && req.method === 'POST') {
      if (!creations.hit(clientIp(req, trustProxy))) {
        json(res, 429, { error: 'rate_limited' });
        return;
      }
      // the creator gets the narrator key; it is shown once and only its hash is stored
      const { code, gmKey } = store.createRoom();
      json(res, 201, { code, gmKey });
      return;
    }
    if (url.startsWith('/api/')) {
      json(res, 404, { error: 'not_found' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, SECURITY_HEADERS);
      return res.end();
    }
    if (url === '/robots.txt') {
      text(res, 'text/plain; charset=utf-8', robotsTxt(publicUrl));
      return;
    }
    if (url === '/sitemap.xml') {
      if (publicUrl) {
        text(res, 'application/xml; charset=utf-8', sitemapXml(publicUrl));
        return;
      }
      res.writeHead(404, SECURITY_HEADERS);
      return res.end('Not found');
    }
    serveStatic(req, res);
  };

  const server = createServer((req, res) => {
    try {
      handle(req, res);
    } catch (e) {
      console.error('request failed', e);
      if (!res.headersSent) json(res, 500, { error: 'internal' });
      else res.destroy();
    }
  });
  server.on('clientError', (_e, socket) => socket.destroy());

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if ((req.url ?? '').split('?')[0] !== '/ws' || !originAllowed(req, allowedOrigins)) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    hub.handleUpgrade(req, socket, head, clientIp(req, trustProxy));
  });
  server.on('close', () => creations.stop());
  return server;
}
