// A throwaway Postgres in memory, with the real migration and Supabase's roles, answering the
// same addresses as Supabase's API. PGlite is not a project dependency: npm i --no-save @electric-sql/pglite
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function startDb() {
  const { PGlite } = await import(pathToFileURL(createRequire(process.env.PGLITE_FROM ?? import.meta.url).resolve('@electric-sql/pglite')).href);
  const db = new PGlite();
  // Supabase grants new tables and functions to these roles by default, so the migration has to take that back.
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;`);
  await db.exec(readFileSync('supabase/migrations/20261227_create_challenge.sql', 'utf8'));

  const key = 'sb_secret_local_test_only';
  const control = { down: false, delay: 0 };
  const quote = (v) => (v === null ? 'NULL' : Array.isArray(v) ? `ARRAY[${v.map(quote)}]::text[]` : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v));
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const reply = (status, value) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    if (control.delay) await new Promise((r) => setTimeout(r, control.delay));
    if (control.down) return reply(503, { message: 'down' });
    const name = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url)?.[1];
    if (!name) return reply(404, {});
    const role = req.headers.apikey === key ? 'service_role' : 'anon';
    const args = Object.entries(JSON.parse(body || '{}')).map(([k, v]) => `${k} => ${quote(v)}`);
    try {
      const value = await db.transaction(async (tx) => {
        await tx.exec(`SET LOCAL ROLE ${role}`);
        return (await tx.query(`SELECT to_jsonb(public.${name}(${args})) AS v`)).rows[0].v;
      });
      reply(200, value);
    } catch (e) {
      reply(e.code === '42501' ? 401 : 400, { code: e.code, message: e.message });
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`, key, control,
    sql: async (text) => (await db.query(text)).rows,
    stop: async () => { server.close(); await db.close(); },
  };
}
