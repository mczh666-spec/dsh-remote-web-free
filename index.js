// dsh-remote-web-free — host half
//
// Free remote access to the local DSH Web UI through Tailscale.
//
// What it does:
//   - Detects Tailscale state and IPv4 tailnet address (via CLI or interface scan).
//   - Runs a tiny HTTP/WebSocket proxy bound to the Tailscale IP.
//   - Mints a DSH browser session cookie so the phone does not need to log in.
//   - Exposes /dsh-remote-free/* routes so the browser half can start/stop
//     the proxy and read its state.
//
// Security notes:
//   - The proxy binds to the Tailscale interface only. If that fails it
//     falls back to 0.0.0.0 with an allow-list limited to localhost and the
//     Tailscale CGNAT range (100.64.0.0/10).
//   - Session cookies are held only in memory and injected by the proxy;
//     anyone who can reach the proxy URL can use the DSH session.

import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import zlib from 'node:zlib';

const execFileAsync = promisify(execFile);

export const inject = ['webServer'];

function getProfileDir() {
  return process.env.DSH_PROFILE_DIR || join(homedir(), '.dsh', 'profiles', 'desktop');
}

function getConfigPath() {
  return join(getProfileDir(), 'dsh-remote-web-free.json');
}

function getLogPath() {
  return join(getProfileDir(), 'dsh-remote-web-free.log');
}

function logDebug(message) {
  try {
    const path = getLogPath();
    mkdirSync(dirname(path), { recursive: true });
    const line = `[${new Date().toISOString()}] ${message}\n`;
    writeFileSync(path, line, { flag: 'a' });
  } catch {
    // ignore
  }
}

function readPluginConfig() {
  try {
    const raw = readFileSync(getConfigPath(), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writePluginConfig(config) {
  try {
    const path = getConfigPath();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(config, null, 2));
    return true;
  } catch (e) {
    return false;
  }
}

// Tailscale CGNAT range: 100.64.0.0/10
function isTailscaleIP(ip) {
  const clean = String(ip || '').replace(/^::ffff:/, '');
  const parts = clean.split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function isLocalhost(ip) {
  const clean = String(ip || '').replace(/^::ffff:/, '');
  return clean === '127.0.0.1' || clean === '::1';
}

function isAllowedRemoteAddress(ip) {
  return isLocalhost(ip) || isTailscaleIP(ip);
}

function findTailscaleCli() {
  const candidates = [
    join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale IPN Client', 'tailscale.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Tailscale', 'tailscale.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Tailscale IPN Client', 'tailscale.exe'),
    join(process.env.LOCALAPPDATA || homedir(), 'Tailscale', 'tailscale.exe'),
    join(process.env.ProgramData || 'C:\\ProgramData', 'Tailscale', 'tailscale.exe'),
    'C:\\Program Files\\Tailscale\\tailscale.exe',
    'C:\\Program Files\\Tailscale IPN Client\\tailscale.exe',
    'C:\\Program Files (x86)\\Tailscale\\tailscale.exe',
    'C:\\Program Files (x86)\\Tailscale IPN Client\\tailscale.exe',
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return 'tailscale';
}

function getTailscaleIPFromInterfaces() {
  const interfaces = networkInterfaces();
  for (const [name, addrs] of Object.entries(interfaces)) {
    const lower = name.toLowerCase();
    if (!lower.includes('tailscale')) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' && addr.family !== 4) continue;
      const ip = addr.address.replace(/^::ffff:/, '');
      if (isTailscaleIP(ip)) return ip;
    }
  }
  // Fallback: scan all interfaces for CGNAT range
  for (const addrs of Object.values(interfaces)) {
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' && addr.family !== 4) continue;
      const ip = addr.address.replace(/^::ffff:/, '');
      if (isTailscaleIP(ip)) return ip;
    }
  }
  return '';
}

async function getTailscaleIP() {
  const cli = findTailscaleCli();
  try {
    const { stdout } = await execFileAsync(cli, ['ip', '-4'], { timeout: 5000 });
    const ip = stdout.trim().split(/\s+/)[0];
    if (isTailscaleIP(ip)) return ip;
  } catch {
    // CLI failed or not installed; fall back to interface scan.
  }
  return getTailscaleIPFromInterfaces();
}

async function getTailscaleRunning() {
  const cli = findTailscaleCli();
  try {
    await execFileAsync(cli, ['status', '--self'], { timeout: 5000 });
    return true;
  } catch {
    return !!getTailscaleIPFromInterfaces();
  }
}

function getUpstreamUrl(ctx) {
  let ws;
  try {
    ws = ctx.webServer;
  } catch {
    ws = null;
  }
  let port = 0;
  for (const v of [ws?.port, ws?.config?.port]) {
    const n = Number(v);
    if (Number.isInteger(n) && n > 0) {
      port = n;
      break;
    }
  }
  if (!port) {
    const raw = String(process.env.DSH_WEB_URL || '').trim();
    if (raw) {
      try {
        const n = Number(new URL(raw).port);
        if (Number.isInteger(n) && n > 0) port = n;
      } catch {
        // ignore
      }
    }
  }
  if (!port) port = 5166;
  return `http://127.0.0.1:${port}`;
}

function getConnectionService(ctx) {
  let holder;
  try {
    holder = ctx.get('connection');
  } catch {
    holder = undefined;
  }
  if (!holder && ctx.connection !== undefined) {
    try {
      holder = ctx.connection;
    } catch {
      // ignore
    }
  }
  if (holder && typeof holder.authenticatedUrl === 'function') return holder;
  if (holder && holder.connection && typeof holder.connection.authenticatedUrl === 'function') {
    return holder.connection;
  }
  return null;
}

function setCookieOf(res) {
  try {
    if (typeof res.headers.getSetCookie === 'function') {
      return res.headers.getSetCookie().join('; ');
    }
  } catch {
    // ignore
  }
  return res.headers.get('set-cookie') || '';
}

async function mintHarnessCookie(ctx) {
  try {
    const svc = getConnectionService(ctx);
    if (!svc) return null;
    const port = ctx.webServer?.port;
    if (!port) return null;
    const tokenUrl = svc.authenticatedUrl(`http://127.0.0.1:${port}`);
    const res = await fetch(tokenUrl, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
    const cookie = setCookieOf(res).split(';')[0].trim();
    if (!cookie || !cookie.startsWith('dsh-auth-')) return null;
    ctx.logger?.info?.('dsh-remote-web-free: minted harness cookie');
    return cookie;
  } catch (e) {
    ctx.logger?.warn?.(`dsh-remote-web-free: failed to mint harness cookie: ${e.message}`);
    return null;
  }
}

function createProxyServer(targetUrl, listenHost, listenPort, cookieStore, ctx) {
  const target = new URL(targetUrl);
  const targetHostname = target.hostname;
  const targetPort = target.port || (target.protocol === 'https:' ? 443 : 80);

  function checkRemoteAllowed(req) {
    if (listenHost !== '0.0.0.0') return true;
    const remote = req.socket.remoteAddress?.replace(/^::ffff:/, '') || '';
    return isAllowedRemoteAddress(remote);
  }

  function isTokenRequest(req) {
    const url = new URL(req.url ?? '/', 'http://x');
    return url.searchParams.has('token');
  }

  function buildHeaders(req, opts = {}) {
    const headers = { ...req.headers };
    // Make the upstream (DSH) see the request as coming from its own loopback origin.
    // The browser sends Origin/Referer for the proxy address; we rewrite them to the
    // upstream origin so Host matches Origin and DSH admits it as a browser peer.
    headers.host = `${targetHostname}:${targetPort}`;
    const upstreamOrigin = `http://${targetHostname}:${targetPort}`;
    if (headers.origin) {
      headers.origin = upstreamOrigin;
    }
    if (headers.referer) {
      try {
        const ref = new URL(headers.referer);
        ref.host = `${targetHostname}:${targetPort}`;
        headers.referer = ref.toString();
      } catch { /* leave unchanged */ }
    }
    if (opts.stripOrigin) {
      // Strip cross-origin fetch indicators that no longer match the rewritten origin.
      delete headers['sec-fetch-site'];
      delete headers['sec-fetch-mode'];
      delete headers['sec-fetch-dest'];
      delete headers['sec-fetch-user'];
    }
    const cookie = cookieStore.get();
    if (cookie && !isTokenRequest(req)) {
      const existing = String(req.headers.cookie || '');
      headers.cookie = existing ? `${existing}; ${cookie}` : cookie;
    }
    return headers;
  }

  function forwardRequest(req, body, headers) {
    return new Promise((resolve, reject) => {
      const proxyReq = http.request({
        hostname: targetHostname,
        port: targetPort,
        path: req.url,
        method: req.method,
        headers,
      }, (proxyRes) => {
        resolve(proxyRes);
      });
      proxyReq.on('error', reject);
      if (body && body.length) proxyReq.write(body);
      proxyReq.end();
    });
  }

  function readBody(req) {
    return new Promise((resolve) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => resolve(chunks.length ? Buffer.concat(chunks) : null));
      req.on('error', () => resolve(null));
    });
  }

  function isHtmlResponse(proxyRes) {
    const ct = proxyRes.headers['content-type'] || '';
    return typeof ct === 'string' && ct.toLowerCase().includes('text/html');
  }

  function makeStreamBaseUrlOverrideScript(proxyUrl) {
    return `<script>(function(){var r;Object.defineProperty(window,'__DSH_TRANSPORT__',{configurable:true,enumerable:true,get:function(){return r},set:function(v){if(v&&typeof v==='object'&&v.streamBaseUrl){try{v.streamBaseUrl='${proxyUrl}'}catch(e){}}r=v}});})();</script>`;
  }

  async function sendHtmlWithOverride(proxyRes, res) {
    const chunks = [];
    for await (const chunk of proxyRes) {
      chunks.push(chunk);
    }
    let body = Buffer.concat(chunks);

    const encoding = String(proxyRes.headers['content-encoding'] || '').toLowerCase();
    if (encoding === 'gzip') {
      body = zlib.gunzipSync(body);
    } else if (encoding === 'deflate') {
      body = zlib.inflateSync(body);
    } else if (encoding === 'br') {
      body = zlib.brotliDecompressSync(body);
    }

    let html = body.toString('utf8');

    const injectScript = makeStreamBaseUrlOverrideScript(cookieStore.proxyUrl);
    const headIdx = html.toLowerCase().indexOf('<head>');
    if (headIdx !== -1) {
      const insertAt = headIdx + '<head>'.length;
      html = html.slice(0, insertAt) + injectScript + html.slice(insertAt);
    } else {
      html = injectScript + html;
    }

    const headers = { ...proxyRes.headers };
    delete headers['content-length'];
    delete headers['content-encoding'];
    res.writeHead(proxyRes.statusCode, headers);
    res.end(html, 'utf8');
  }

  const server = http.createServer(async (req, res) => {
    // Client disconnects (phone closed, network dropped) surface as ECONNRESET on
    // the request/response sockets. Swallow them so they cannot crash the host.
    req.on('error', (err) => {
      logDebug(`http req error ${req.method} ${req.url}: ${err?.message || err}`);
    });
    res.on('error', (err) => {
      logDebug(`http res error ${req.method} ${req.url}: ${err?.message || err}`);
    });
    req.socket?.on('error', (err) => {
      logDebug(`http req socket error ${req.method} ${req.url}: ${err?.message || err}`);
    });

    if (!checkRemoteAllowed(req)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    const body = await readBody(req);

    try {
      let proxyRes = await forwardRequest(req, body, buildHeaders(req));

      if (proxyRes.statusCode === 401) {
        ctx.logger?.info?.('dsh-remote-web-free: upstream returned 401, refreshing harness cookie');
        await cookieStore.refresh();
        proxyRes = await forwardRequest(req, body, buildHeaders(req));
      }

      if (isHtmlResponse(proxyRes)) {
        await sendHtmlWithOverride(proxyRes, res);
        return;
      }

      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    } catch (err) {
      ctx.logger?.warn?.(`dsh-remote-web-free: proxy forward error: ${err.message}`);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end('Bad Gateway: ' + err.message);
      } else {
        res.end();
      }
    }
  });

  server.on('upgrade', async (req, socket, head) => {
    const clientIP = req.socket.remoteAddress?.replace(/^::ffff:/, '') || '';
    logDebug(`upgrade ${req.url} from ${clientIP}, host=${req.headers.host}, origin=${req.headers.origin}`);
    if (!checkRemoteAllowed(req)) {
      logDebug(`upgrade rejected: IP ${clientIP} not allowed`);
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }

    async function tryUpgrade(headers) {
      return new Promise((resolve, reject) => {
        logDebug(`upstream ws request ${req.url} to ${targetHostname}:${targetPort}`);
        const proxyReq = http.request({
          hostname: targetHostname,
          port: targetPort,
          path: req.url,
          method: req.method,
          headers,
        });

        proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
          logDebug(`upstream ws 101 for ${req.url}, headers=${JSON.stringify(proxyRes.headers)}`);
          let response = 'HTTP/1.1 101 Switching Protocols\r\n';
          for (const [k, v] of Object.entries(proxyRes.headers)) {
            response += `${k}: ${v}\r\n`;
          }
          response += '\r\n';
          const ok = socket.write(response);
          logDebug(`sent 101 to client for ${req.url}, write ok=${ok}`);

          // Forward any buffered data in the correct directions before piping.
          if (proxyHead && proxyHead.length) {
            socket.write(proxyHead);
            logDebug(`forwarded proxyHead ${proxyHead.length} bytes`);
          }
          if (head && head.length) {
            proxySocket.write(head);
            logDebug(`forwarded head ${head.length} bytes`);
          }

          // Permanent no-op error handlers: a client disappearing (phone closed,
          // network dropped) must never crash the host process. We log and ignore.
          socket.on('error', (err) => {
            logDebug(`client socket error for ${req.url}: ${err?.message || err}`);
          });
          proxySocket.on('error', (err) => {
            logDebug(`upstream socket error for ${req.url}: ${err?.message || err}`);
          });

          proxySocket.pipe(socket);
          socket.pipe(proxySocket);
          logDebug(`piped sockets for ${req.url}`);

          let cleaned = false;
          const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            try { proxySocket.unpipe(socket); } catch {}
            try { socket.unpipe(proxySocket); } catch {}
            try { proxySocket.destroy(); } catch {}
            try { socket.destroy(); } catch {}
          };
          proxySocket.on('close', () => {
            logDebug(`upstream socket close for ${req.url}`);
            cleanup();
          });
          socket.on('close', () => {
            logDebug(`client socket close for ${req.url}`);
            cleanup();
          });

          resolve();
        });

        proxyReq.on('error', (e) => {
          logDebug(`upstream ws error for ${req.url}: ${e.message}`);
          reject(e);
        });
        proxyReq.on('response', (res) => {
          logDebug(`upstream ws non-upgrade response ${res.statusCode} for ${req.url}`);
          if (res.statusCode === 401) reject({ statusCode: 401 });
          else reject(new Error(`Unexpected response ${res.statusCode}`));
        });

        proxyReq.end();
      });
    }

    try {
      await tryUpgrade(buildHeaders(req, { stripOrigin: true }));
    } catch (e) {
      logDebug(`upgrade failed for ${req.url}: ${e?.message || e}, status=${e.statusCode}`);
      if (e && e.statusCode === 401) {
        ctx.logger?.info?.('dsh-remote-web-free: ws upgrade 401, refreshing harness cookie');
        await cookieStore.refresh();
        try {
          await tryUpgrade(buildHeaders(req));
        } catch (e2) {
          socket.end();
        }
      } else {
        socket.end();
      }
    }
  });

  // Last-resort guards: malformed requests and raw socket resets must not become
  // uncaught exceptions that take down the DSH host process.
  server.on('clientError', (err, socket) => {
    logDebug(`clientError: ${err?.message || err}`);
    try {
      if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      else socket.destroy();
    } catch {}
  });

  server.on('error', (err) => {
    logDebug(`proxy server error: ${err?.message || err}`);
    ctx.logger?.warn?.(`dsh-remote-web-free: proxy server error: ${err?.message || err}`);
  });

  return server;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({ __parseError: true, raw });
      }
    });
    req.on('error', () => resolve({ __parseError: true }));
  });
}

/**
 * Cleanup of the currently mounted generation.
 *
 * A bundle can be applied more than once in one process (HMR module reload,
 * duplicate activation after an install/enable). The webserver rejects a
 * second exact route on the same path, which used to leave the plugin in a
 * `failed` state. Disposing the previous generation first makes activation
 * idempotent. The slot lives on `globalThis` because HMR may evaluate this
 * module again as a fresh module instance, and a module-local variable would
 * not see the previous generation's cleanup.
 */
const ACTIVE_CLEANUP = Symbol.for('dsh-remote-web-free.active-cleanup');

export function apply(ctx, config = {}) {
  const previous = globalThis[ACTIVE_CLEANUP];
  if (typeof previous === 'function') {
    try {
      previous();
    } catch {
      // A half-disposed previous generation must not block the new one.
    }
  }
  globalThis[ACTIVE_CLEANUP] = null;

  const proxyPort = Number(config.proxyPort) || 35166;
  const upstreamUrl = getUpstreamUrl(ctx);
  const pluginConfig = readPluginConfig();

  const state = {
    running: false,
    url: '',
    tailscaleIP: '',
    tailscaleRunning: false,
    upstreamUrl,
    error: '',
    listenHost: '',
    authenticated: false,
    autoStart: !!pluginConfig.autoStart,
  };

  let proxyServer = null;
  let harnessCookie = '';

  const cookieStore = {
    proxyUrl: upstreamUrl,
    get: () => harnessCookie,
    refresh: async () => {
      harnessCookie = await mintHarnessCookie(ctx) || '';
      state.authenticated = !!harnessCookie;
      return harnessCookie;
    },
  };

  async function refreshTailscaleState() {
    state.tailscaleRunning = await getTailscaleRunning();
    state.tailscaleIP = await getTailscaleIP();
  }

  async function startProxy() {
    if (proxyServer) {
      return { ok: true, message: 'Proxy already running' };
    }

    await refreshTailscaleState();

    if (!state.tailscaleIP) {
      state.error = 'Tailscale is not running or has no tailnet IPv4 address. Run "tailscale status" to check.';
      return { ok: false, error: state.error };
    }

    // Pre-mint the session cookie so the phone can open the page immediately.
    await cookieStore.refresh();
    if (!harnessCookie) {
      state.error = 'Could not mint a DSH browser session cookie. The DSH connection service may not be available.';
      return { ok: false, error: state.error };
    }

    let listenHost = state.tailscaleIP;
    let server;

    cookieStore.proxyUrl = `http://${state.tailscaleIP}:${proxyPort}`;

    try {
      server = createProxyServer(upstreamUrl, listenHost, proxyPort, cookieStore, ctx);
      await new Promise((resolve, reject) => {
        server.listen(proxyPort, listenHost, (err) => {
          if (err) reject(err);
          else resolve();
        });
        server.once('error', reject);
      });
    } catch (e) {
      try {
        listenHost = '0.0.0.0';
        server = createProxyServer(upstreamUrl, listenHost, proxyPort, cookieStore, ctx);
        await new Promise((resolve, reject) => {
          server.listen(proxyPort, listenHost, (err) => {
            if (err) reject(err);
            else resolve();
          });
          server.once('error', reject);
        });
      } catch (e2) {
        state.error = `Failed to start proxy: ${e2.message}`;
        return { ok: false, error: state.error };
      }
    }

    proxyServer = server;
    state.running = true;
    state.listenHost = listenHost;
    state.url = `http://${state.tailscaleIP}:${proxyPort}`;
    state.error = '';

    server.on('error', (err) => {
      ctx.logger?.warn?.(`dsh-remote-web-free: proxy error: ${err.message}`);
    });

    return { ok: true, ...state };
  }

  async function stopProxy() {
    if (proxyServer) {
      proxyServer.close();
      proxyServer = null;
    }
    harnessCookie = '';
    state.running = false;
    state.url = '';
    state.listenHost = '';
    state.error = '';
    state.authenticated = false;
    return { ok: true, ...state };
  }

  const routes = [
    {
      path: '/dsh-remote-free/status',
      method: 'GET',
      handler: async (_req, res) => {
        await refreshTailscaleState();
        state.authenticated = !!harnessCookie;
        sendJson(res, 200, state);
      },
    },
    {
      path: '/dsh-remote-free/start',
      method: 'POST',
      handler: async (_req, res) => {
        const result = await startProxy();
        sendJson(res, result.ok ? 200 : 503, result);
      },
    },
    {
      path: '/dsh-remote-free/stop',
      method: 'POST',
      handler: async (_req, res) => {
        const result = await stopProxy();
        sendJson(res, 200, result);
      },
    },
    {
      path: '/dsh-remote-free/toggle',
      method: 'POST',
      handler: async (_req, res) => {
        const result = state.running ? await stopProxy() : await startProxy();
        sendJson(res, 200, result);
      },
    },
    {
      path: '/dsh-remote-free/auto-start',
      method: 'ALL',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          sendJson(res, 200, { ok: true, autoStart: state.autoStart });
        } else if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const value = !!(body && body.autoStart);
          state.autoStart = value;
          pluginConfig.autoStart = value;
          const saved = writePluginConfig(pluginConfig);
          sendJson(res, saved ? 200 : 500, { ok: saved, autoStart: value });
        } else {
          res.writeHead(405);
          res.end();
        }
      },
    },
  ];

  const disposers = [];
  for (const route of routes) {
    const dispose = ctx.webServer.register({
      kind: 'exact',
      path: route.path,
      handler: (req, res) => {
        const url = new URL(req.url ?? '/', 'http://x');
        if (url.pathname !== route.path || (route.method !== 'ALL' && req.method !== route.method)) {
          res.writeHead(404);
          res.end();
          return;
        }
        Promise.resolve(route.handler(req, res)).catch((e) => {
          ctx.logger?.warn?.(`dsh-remote-web-free: ${route.method} ${route.path} failed: ${e?.stack || e}`);
          if (!res.headersSent) {
            sendJson(res, 500, { ok: false, error: String(e?.message || e) });
          } else {
            res.end();
          }
        });
      },
    });
    disposers.push(dispose);
  }

  ctx.logger?.info?.(`dsh-remote-web-free: routes ready (upstream=${upstreamUrl}, proxyPort=${proxyPort})`);

  if (state.autoStart) {
    // Defer auto-start so DSH services (including connection) are fully ready.
    setTimeout(() => {
      startProxy().then((result) => {
        if (result.ok) {
          ctx.logger?.info?.('dsh-remote-web-free: auto-started proxy');
        } else {
          ctx.logger?.warn?.(`dsh-remote-web-free: auto-start failed: ${result.error || result.message}`);
        }
      }).catch((e) => {
        ctx.logger?.warn?.(`dsh-remote-web-free: auto-start error: ${e.message}`);
      });
    }, 3000);
  }

  const cleanup = () => {
    stopProxy();
    for (const dispose of disposers) dispose();
    if (globalThis[ACTIVE_CLEANUP] === cleanup) globalThis[ACTIVE_CLEANUP] = null;
  };
  globalThis[ACTIVE_CLEANUP] = cleanup;
  return cleanup;
}
