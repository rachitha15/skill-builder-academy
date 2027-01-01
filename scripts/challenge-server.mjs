// The built site, the functions in api/ and a throwaway database, on one local address:
//   npm run build && node scripts/challenge-server.mjs     (PORT=4180, OWNER_PASSWORD=...)
// `npm run dev` and `vite preview` have no api/, so there the page says its numbers are unavailable.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer as createVite } from 'vite';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

export async function startServer({ dist = 'dist', port = 0, password = 'local-owner-password' } = {}) {
  const { startDb } = await import(process.env.CHALLENGE_TEST_DB ?? './challenge-db.mjs');
  const db = await startDb();
  Object.assign(process.env, { CHALLENGE_SUPABASE_URL: db.url, CHALLENGE_SUPABASE_SECRET_KEY: db.key, CHALLENGE_OWNER_PASSWORD: password });
  const vite = await createVite({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
  const routes = Object.fromEntries(await Promise.all(['challenge', 'owner', 'unsubscribe'].map(async (n) => [`/api/${n}`, await vite.ssrLoadModule(`/api/${n}.ts`)])));

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const handler = routes[url.pathname]?.[req.method];
    if (routes[url.pathname]) {
      if (!handler) return res.writeHead(405).end();
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
      headers.set('x-real-ip', req.headers['x-test-ip'] ?? '127.0.0.1');
      const response = await handler(new Request(url, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }));
      response.headers.forEach((v, k) => k !== 'set-cookie' && res.setHeader(k, v));
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader('set-cookie', cookies);
      return res.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
    }
    // Everything else as in vercel.json: a file if there is one, otherwise the app.
    const wanted = path.join(dist, path.normalize(decodeURIComponent(url.pathname)));
    const file = [wanted, path.join(wanted, 'index.html')].find((f) => existsSync(f) && statSync(f).isFile()) ?? path.join(dist, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, db, password, stop: async () => { server.closeAllConnections(); server.close(); await vite.close(); await db.stop(); } };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { base, password } = await startServer({ port: Number(process.env.PORT ?? 4180), password: process.env.OWNER_PASSWORD });
  console.log(`Site:      ${base}\nDashboard: ${base}/api/owner   (password: ${password})\nEverything is deleted when you stop this with Ctrl+C.`);
}
