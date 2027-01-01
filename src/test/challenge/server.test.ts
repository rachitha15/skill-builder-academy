import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STATE_COOKIE, emptyState, readState, writeState } from "@/features/challenge/contract";
import { challengeDay, parseStartDate } from "@/features/challenge/start-date";
import type { Env, Rpc } from "../../../server/challenge/env";
import { DbError, createRpc, readEnv } from "../../../server/challenge/env";
import { getOwner, postOwner } from "../../../server/challenge/owner";
import { getCounts, normaliseEmail, postAction } from "../../../server/challenge/public";
import { getUnsubscribe, postUnsubscribe } from "../../../server/challenge/unsubscribe";

const SITE = "https://www.untutorial.in";
const VISIT = "2f1c7c0e-6a53-4d5c-9d63-0a5b8c1d2e3f";
const TOKEN = "0b9f8a52-0f4f-4c5e-9d0b-2f4d6a7c8e10";
const JOIN = { visit: VISIT, action: "join", email: "asha@example.com", updates: false, source: "homepage", completed: [], fax: "" };
const PASSWORD = "a-long-enough-password";

let calls: [string, Record<string, unknown> | undefined][];
let logs: string;
const makeEnv = (answers: Record<string, unknown> = {}, over: Partial<Env> = {}): Env => {
  const rpc = (async (name: string, args?: Record<string, unknown>) => {
    calls.push([name, args]);
    const answer = name in answers ? answers[name] : name === "challenge_take" ? true : name === "challenge_join" ? { result: "new", unsubscribe_token: TOKEN } : null;
    if (answer instanceof Error) throw answer;
    return answer;
  }) as Rpc;
  return { ...readEnv({ CHALLENGE_SUPABASE_SECRET_KEY: "k", CHALLENGE_OWNER_PASSWORD: PASSWORD }), rpc, ...over };
};
const request = (body: unknown, headers: Record<string, string> = {}, path = "/api/challenge") =>
  new Request(SITE + path, { method: "POST", headers: { origin: SITE, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const act = (body: unknown, env = makeEnv(), headers?: Record<string, string>) => postAction(request(body, headers), env);
const cookies = (r: Response) => r.headers.getSetCookie();
const did = (name: string) => calls.filter(([n]) => n === name).map(([, args]) => args);

beforeEach(() => {
  // jsdom doesn't have this. Node and Vercel do.
  AbortSignal.timeout ??= () => new AbortController().signal;
  calls = [];
  logs = "";
  vi.spyOn(console, "log").mockImplementation((line) => { logs += `${line}\n`; });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("emails", () => {
  it("trims and lower-cases, and keeps dots and tags", () => {
    expect(normaliseEmail("  Asha.K+ai@Example.CO.in \n")).toBe("asha.k+ai@example.co.in");
    expect(normaliseEmail("siobhan.o’brien@example.com")).toBe("siobhan.o'brien@example.com");
    expect(normaliseEmail("名前@例え.jp")).toBe("名前@例え.jp");
  });
  it.each([
    "", "a", "a@b", "a@b.", "@b.com", "a b@c.com", "a@b..com", "a..b@c.com", "a.@c.com", "a@@b.com", "a@-b.com", "a@b.com,c@d.com", "<a@b.com>", "a@b.com\u0000x", "=1+1@b.com", "+a@b.com", "-a@b.com", "@sum@b.com", "'a@b.com",
    `${"a".repeat(65)}@b.com`, `a@${"b.".repeat(130)}com`, null, 5, ["a@b.com"], { email: "a@b.com" },
  ])("refuses %j", (value) => expect(normaliseEmail(value)).toBeNull());
});

describe("requests from the page", () => {
  it.each([
    ["another site", { origin: "https://evil.example" }], ["no origin", { origin: "" }], ["a blanked origin", { origin: "null" }],
    ["a plain form", { "content-type": "application/x-www-form-urlencoded" }],
  ])("refuses %s before touching the database", async (_name, headers) => {
    expect((await act(JOIN, makeEnv(), headers)).status).toBe(403);
    expect(calls).toEqual([]);
  });
  it.each([
    ["not JSON", "{"], ["null", "null"], ["no visit ID", { ...JOIN, visit: undefined }], ["a short visit ID", { ...JOIN, visit: "1" }], ["an unknown action", { visit: VISIT, action: "drop" }],
    ["a bad email", { ...JOIN, email: "nope" }], ["consent that isn't true or false", { ...JOIN, updates: "yes" }], ["an unknown source", { ...JOIN, source: "x" }],
    ["a rating outside the list", { visit: VISIT, action: "feedback", challenge: "reply-test", useful: "great" }], ["a comment that is too long", { visit: VISIT, action: "feedback", challenge: "reply-test", useful: "yes", comment: "x".repeat(501) }],
    ["a bad challenge ID", { visit: VISIT, action: "complete", challenge: "../x" }], ["an answer outside the list", { visit: VISIT, action: "real-work", challenge: "reply-test", answer: "yes" }],
  ])("refuses %s", async (_name, body) => {
    expect((await act(body)).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("refuses a huge body", async () => expect((await act({ ...JOIN, fax: "x".repeat(9_000) })).status).toBe(413));

  it("joins with only what it needs, and sets a cookie pages can't read", async () => {
    const response = await act({ ...JOIN, email: " Asha@Example.com", completed: ["reply-test", "<x>"], role: "admin" });
    expect(await response.json()).toEqual({ ok: true });
    expect(did("challenge_join")).toEqual([{ p_email: "asha@example.com", p_session_hash: expect.stringMatching(/^[0-9a-f]{64}$/), p_current_hash: null, p_source: "homepage", p_updates: false, p_completed: ["reply-test"] }]);
    const [member, state] = cookies(response);
    expect(member).toMatch(/^untutorial_member=[0-9a-f]{64}; Path=\/api\/challenge; Max-Age=31536000; SameSite=Lax; HttpOnly; Secure$/);
    // The database gets a hash, so a copy of it can't be used to act as anyone.
    expect(member).not.toContain((did("challenge_join")[0] as { p_session_hash: string }).p_session_hash);
    expect(readState(state.split(";")[0])).toEqual({ joined: true, done: ["reply-test"], useful: {}, realWork: {} });
    expect(cookies(response).join() + logs).not.toMatch(/asha|example/i);
  });
  it("answers the same way whether or not the email had joined", async () => {
    const seen = [];
    for (const result of ["new", "exists", "retry"]) {
      const response = await act(JOIN, makeEnv({ challenge_join: { result } }));
      seen.push([response.status, await response.text(), cookies(response), [...response.headers.keys()]]);
    }
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[2]).toEqual(seen[0]);
  });
  it("gives a retry the same token, and a different person or visit a different one", async () => {
    const token = async (body: object) => cookies(await act({ ...JOIN, ...body }))[0];
    const first = await token({});
    expect(await token({})).toBe(first);
    expect(await token({ email: "b@example.com" })).not.toBe(first);
    expect(await token({ visit: VISIT.replace("2", "3") })).not.toBe(first);
  });
  it("keeps this browser's own signup when it joins again", async () => {
    const mine = "a".repeat(64);
    const response = await act(JOIN, makeEnv({ challenge_join: { result: "already_here" } }), { cookie: `untutorial_member=${mine}` });
    expect(cookies(response)[0]).toContain(`untutorial_member=${mine};`);
  });
  it("tells a bot that filled the trap that all is well, and saves nothing", async () => {
    const trapped = await act({ ...JOIN, fax: "123" });
    expect(await trapped.json()).toEqual({ ok: true });
    expect(cookies(trapped)).toHaveLength(2);
    expect(did("challenge_join")).toEqual([]);
  });
  it("stops at the limit", async () => {
    const response = await act(JOIN, makeEnv({ challenge_take: false }));
    expect([response.status, await response.json()]).toEqual([429, { ok: false, error: "slow_down" }]);
    expect(did("challenge_join")).toEqual([]);
  });
  it("counts addresses without storing them, and treats one IPv6 connection as one", async () => {
    const bucket = async (ip: string) => {
      calls = [];
      await act(JOIN, makeEnv(), { "x-real-ip": ip });
      return (did("challenge_take")[0] as { p_bucket: string }).p_bucket;
    };
    expect(await bucket("203.0.113.9")).toMatch(/^join:[0-9a-f]{64}$/);
    expect(await bucket("2001:db8:1:2:aaaa::1")).toBe(await bucket("2001:db8:1:2:bbbb::9"));
    expect(await bucket("2600:3c00::5:1:1:1")).toBe(await bucket("2600:3c00:0:0:6:1:1:1"));
    expect(await bucket("2600:3c00::1")).not.toBe(await bucket("2600:3c00:0:1::1"));
    expect(await bucket("203.0.113.9")).not.toBe(await bucket("203.0.113.10"));
  });
  it.each([[new DbError("unreachable"), 503], [new DbError("23505"), 503], [new DbError("23503"), 400], [new Error("Key (email)=(asha@example.com) exists"), 503]])("reports %s without detail", async (error, status) => {
    const response = await act(JOIN, makeEnv({ challenge_join: error }));
    expect(response.status).toBe(status);
    expect(cookies(response)).toEqual([]);
    expect((await response.text()) + logs).not.toMatch(/asha|Key/);
  });
  it("is unavailable, not broken, before the database is set up", async () => {
    const env = readEnv({});
    expect((await act(JOIN, env)).status).toBe(503);
    const counts = await getCounts(env);
    expect([counts.status, counts.headers.get("cache-control")]).toEqual([503, "no-store"]);
  });

  it("saves a comment as text, without control characters", async () => {
    await act({ visit: VISIT, action: "feedback", challenge: "reply-test", useful: "no", comment: "  <b>Hi</b>\u0000\nthere\u0007 " });
    expect(did("challenge_answer")[0]).toMatchObject({ p_useful: "no", p_comment: "<b>Hi</b>\nthere", p_real_work: null });
  });
  it("gives an anonymous browser its own cookie once, and never ties it to a signup", async () => {
    const rate = { visit: VISIT, action: "feedback", challenge: "reply-test", useful: "yes" };
    const first = await act(rate);
    const mine = cookies(first).find((c) => c.startsWith("untutorial_feedback="))!.split(";")[0];
    expect(did("challenge_answer")[0]).toMatchObject({ p_session_hash: null, p_browser_hash: expect.any(String), p_comment: null });
    expect(cookies(await act(rate, makeEnv(), { cookie: mine })).some((c) => c.startsWith("untutorial_feedback="))).toBe(false);
    calls = [];
    const joined = await act(rate, makeEnv(), { cookie: `untutorial_member=${"b".repeat(64)}` });
    expect(did("challenge_answer")[0]).toMatchObject({ p_session_hash: expect.any(String), p_browser_hash: expect.any(String) });
    expect(cookies(joined)).toHaveLength(2); // The browser code too, so a rating whose reply was lost just before joining can still be found and deleted.
  });
  it("forgets this browser when someone leaves", async () => {
    const response = await act({ visit: VISIT, action: "leave" }, makeEnv(), { cookie: `untutorial_member=${"b".repeat(64)}; ${STATE_COOKIE}=${writeState({ joined: true, done: ["reply-test"], useful: {}, realWork: { "reply-test": "helped" } })}` });
    expect(did("challenge_leave")).toHaveLength(1);
    expect(cookies(response)[0]).toMatch(/^untutorial_member=; Path=\/api\/challenge; Max-Age=0;/);
    expect(cookies(response)[1]).toMatch(/^untutorial_feedback=;.*Max-Age=0/);
    expect(readState(cookies(response)[2].split(";")[0])).toEqual(emptyState());
  });
});

describe("public numbers", () => {
  it("passes on three numbers and nothing else, cached for a minute", async () => {
    const response = await getCounts(makeEnv({ challenge_public_counts: { joined: 4, challenges: 1, helped: 2, emails: ["asha@example.com"] } }));
    expect(await response.json()).toEqual({ joined: 4, challenges: 1, helped: 2 });
    expect(response.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=60");
  });
  it.each([new DbError("unreachable"), null, {}, { joined: "4", challenges: 1, helped: 2 }])("says unavailable instead of zero for %s", async (answer) => {
    const response = await getCounts(makeEnv({ challenge_public_counts: answer }));
    expect([response.status, await response.json()]).toEqual([503, { ok: false, error: "unavailable" }]);
  });
});

describe("welcome email", () => {
  const settings = { apiKey: "key", from: "Rachitha <hi@example.com>" };
  it("goes only to a new person who agreed, and only when set up", async () => {
    const sent = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", sent);
    await act({ ...JOIN, updates: true });
    await act(JOIN, makeEnv({}, { email: settings }));
    await act({ ...JOIN, updates: true }, makeEnv({ challenge_join: { result: "exists" } }, { email: settings }));
    await act({ ...JOIN, updates: true, fax: "1" }, makeEnv({}, { email: settings }));
    expect(sent).not.toHaveBeenCalled();
    await act({ ...JOIN, updates: true }, makeEnv({}, { email: settings }));
    expect(sent).toHaveBeenCalledTimes(1);
    const mail = JSON.parse((sent.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(mail.to).toEqual(["asha@example.com"]);
    expect(mail.text).toContain(`${SITE}/api/unsubscribe?t=${TOKEN}`);
    expect(mail.headers["List-Unsubscribe"]).toContain(TOKEN);
    expect(logs).not.toMatch(/asha/);
  });
  it("goes to one address once a month, and its stop link opens the site they joined on", async () => {
    const sent = vi.fn(async (_url: string, _init: { body: string }) => new Response("{}"));
    vi.stubGlobal("fetch", sent);
    const env = makeEnv({}, { email: { apiKey: "k", from: "R <r@example.com>" } });
    await act({ ...JOIN, updates: true }, env);
    expect(did("challenge_take").at(-1)).toEqual({ p_bucket: expect.stringMatching(/^welcome:[0-9a-f]{64}$/), p_limit: 1, p_window_seconds: 2_592_000 });
    expect(sent.mock.calls[0][1].body).toContain(`${SITE}/api/unsubscribe?t=${TOKEN}`);
    const rpc = (async (name: string, args?: Record<string, unknown>) => (String(args?.p_bucket).startsWith("welcome:") ? false : env.rpc!(name, args))) as Rpc;
    expect((await act({ ...JOIN, updates: true }, { ...env, rpc })).status).toBe(200);
    expect(sent).toHaveBeenCalledTimes(1);
  });
  it("can fail without affecting the signup", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network"); }));
    expect((await act({ ...JOIN, updates: true }, makeEnv({}, { email: settings }))).status).toBe(200);
  });
});

describe("unsubscribe link", () => {
  const url = `${SITE}/api/unsubscribe?t=${TOKEN}`;
  const post = (body: string, env = makeEnv({ challenge_unsubscribe: true }), address = url) => postUnsubscribe(new Request(address, { method: "POST", body }), env);
  it("only asks when opened, because mail apps open links by themselves", async () => {
    const page = await getUnsubscribe(new Request(url)).text();
    expect(page).toMatch(/Stop challenge emails\?/);
    expect(calls).toEqual([]);
  });
  it("stops emails, including from a mail app's own button, and deletes only when asked to", async () => {
    for (const body of ["action=stop", "List-Unsubscribe=One-Click", ""]) expect((await post(body)).status).toBe(200);
    await post("action=delete");
    expect(did("challenge_unsubscribe").map((a) => a!.p_delete)).toEqual([false, false, false, true]);
  });
  it("handles a bad link and a failure plainly", async () => {
    expect(getUnsubscribe(new Request(`${SITE}/api/unsubscribe?t="><script>`)).status).toBe(404);
    expect((await post("", makeEnv({ challenge_unsubscribe: false }))).status).toBe(404);
    expect((await post("", makeEnv({ challenge_unsubscribe: new DbError("x") }))).status).toBe(503);
  });
});

describe("owner dashboard", () => {
  const NOW = 1_800_000_000_000;
  const report = {
    joined: 1, challenges: 1, helped: 0, opted_in: 1,
    by_challenge: [{ title: "The Reply Test", completed: 1, joined_yes: 1, joined_somewhat: 0, joined_no: 0, anonymous_yes: 0, anonymous_somewhat: 0, anonymous_no: 0, not_yet: 0, did_not_help: 0, helped: 0, uncounted_real_work: 0 }],
    enrolments: [{ email: "asha@example.com", created_at: "2027-01-04T20:00:00Z", join_source: "homepage", updates_consent: true, unsubscribed_at: null }],
    comments: [{ updated_at: "2027-01-04T20:00:00Z", title: "The Reply Test", useful: "yes", comment: '<img src=x onerror="alert(1)">', joined: false }],
  };
  const answers = { challenge_owner_report: report, challenge_owner_emails: [{ email: 'o"neil@example.com', created_at: "2027-01-04", updates_consent_at: "2027-01-04", updates_consent_source: "homepage", unsubscribe_token: TOKEN }] };
  const get = (query = "", cookie = "", env = makeEnv(answers), now = NOW) => getOwner(new Request(`${SITE}/api/owner${query}`, { headers: { cookie } }), env, now);
  const signIn = (password: string, env = makeEnv(answers), headers = {}) =>
    postOwner(request(new URLSearchParams({ action: "login", password }).toString(), { "content-type": "application/x-www-form-urlencoded", ...headers }, "/api/owner"), env, NOW);
  const session = async () => cookies(await signIn(PASSWORD))[0].split(";")[0];

  it("shows nothing but a sign-in form to anyone else", async () => {
    for (const cookie of ["", "untutorial_owner=", "untutorial_owner=1900000000000.abc", `untutorial_owner=1900000000000.${"0".repeat(64)}`, "untutorial_owner=x.y"]) {
      for (const query of ["", "?export=emails"]) {
        const response = await get(query, cookie);
        expect([response.status, response.headers.get("cache-control")]).toEqual([401, "no-store"]);
        expect(await response.text()).not.toMatch(/asha|csv/i);
      }
    }
    expect(calls).toEqual([]);
  });
  it("signs in with the password only, for 12 hours", async () => {
    expect((await signIn("wrong")).status).toBe(401);
    expect((await signIn("")).status).toBe(401);
    const response = await signIn(PASSWORD);
    expect([response.status, response.headers.get("location")]).toEqual([303, "/api/owner"]);
    expect(cookies(response)[0]).toMatch(/HttpOnly; Secure$/);
    expect(cookies(response)[0]).toMatch(/SameSite=Strict/);
    const cookie = await session();
    expect((await get("", cookie)).status).toBe(200);
    expect((await get("", cookie, makeEnv(answers), NOW + 12 * 3_600_000 + 1)).status).toBe(401);
    // Pushing the expiry back breaks the signature.
    expect((await get("", cookie.replace(/=\d/, "=2"))).status).toBe(401);
  });
  it("ends sessions when the password changes", async () => {
    const changed = makeEnv(answers, { ownerPassword: "another-long-password" });
    expect((await get("", await session(), changed)).status).toBe(401);
  });
  it("refuses other sites, limits guesses, and stays shut without a proper password", async () => {
    expect((await signIn(PASSWORD, makeEnv(answers), { origin: "https://evil.example" })).status).toBe(403);
    expect((await signIn(PASSWORD, makeEnv({ challenge_take: false }))).status).toBe(429);
    expect((await signIn(PASSWORD, makeEnv({ challenge_take: new DbError("x") }))).status).toBe(503);
    const short = readEnv({ CHALLENGE_SUPABASE_URL: "https://x.example", CHALLENGE_SUPABASE_SECRET_KEY: "k", CHALLENGE_OWNER_PASSWORD: "short" });
    expect(short.ownerPassword).toBeNull();
    expect((await get("", "", short)).status).toBe(503);
    expect(await (await get("", "", short)).text()).toMatch(/Preview<\/strong> deployment, and its <strong>CHALLENGE_OWNER_PASSWORD<\/strong> is shorter than 16/);
    const missing = readEnv({ CHALLENGE_SUPABASE_URL: "https://x.example", CHALLENGE_SUPABASE_SECRET_KEY: "k", VERCEL_ENV: "production" });
    expect(await (await get("", "", missing)).text()).toMatch(/Production<\/strong> deployment, and its <strong>CHALLENGE_OWNER_PASSWORD<\/strong> is missing/);
    expect(await (await get("", "", readEnv({ CHALLENGE_OWNER_PASSWORD: PASSWORD }))).text()).toMatch(/CHALLENGE_SUPABASE_URL/);
    expect((await signIn("short", short)).status).toBe(503);
  });
  it("shows people's text as text, in Indian time", async () => {
    const response = await get("", await session());
    const page = await response.text();
    expect(page).not.toMatch(/<img/);
    expect(page).toContain("&#60;img src=x");
    expect(page).toContain("5 Jan 2027, 01:30");
    expect(response.headers.get("content-security-policy")).toMatch(/default-src 'none'/);
    expect(response.headers.get("x-robots-tag")).toMatch(/noindex/);
  });
  it("exports emails with an unsubscribe link each, safely quoted", async () => {
    const response = await get("?export=emails", await session());
    expect(response.headers.get("content-disposition")).toMatch(/attachment; filename="challenge-emails-2027-01-15\.csv"/);
    const [, row] = (await response.text()).split("\r\n");
    expect(row).toBe(`"o""neil@example.com","2027-01-04","2027-01-04","homepage","${SITE}/api/unsubscribe?t=${TOKEN}"`);
  });
  it("says so when the database is down", async () => {
    const cookie = await session();
    expect((await get("", cookie, makeEnv({ challenge_owner_report: new DbError("x") }))).status).toBe(503);
  });
});

describe("database calls", () => {
  it("sends each kind of key the way Supabase expects", async () => {
    const sent = vi.fn(async () => Response.json(1));
    vi.stubGlobal("fetch", sent);
    await createRpc("https://x.supabase.co/", "sb_secret_abc")("f");
    await createRpc("https://x.supabase.co", "eyJabc")("f", { a: 1 });
    const [first, second] = sent.mock.calls as unknown as [string, { headers: Record<string, string> }][];
    expect(first[0]).toBe("https://x.supabase.co/rest/v1/rpc/f");
    expect(first[1].headers).toEqual({ apikey: "sb_secret_abc", "Content-Type": "application/json" });
    expect(second[1].headers.Authorization).toBe("Bearer eyJabc");
  });
  it("keeps the database's own messages out of errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ code: "23505", message: "Key (email)=(asha@example.com) exists" }, { status: 409 })));
    await expect(createRpc("https://x.example", "k")("f")).rejects.toThrow(/^database: 23505$/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
    await expect(createRpc("https://x.example", "k")("f")).rejects.toThrow("database: http_502");
  });
});

describe("start date", () => {
  it("is hidden when blank and stops the build when wrong", () => {
    expect([undefined, "", "  "].map(parseStartDate)).toEqual([null, null, null]);
    expect(challengeDay(null)).toBeNull();
    for (const wrong of ["4 Jan 2027", "2027-1-4", "2027-02-30", "2027-13-01"]) expect(() => parseStartDate(wrong)).toThrow(/VITE_CHALLENGE_START_DATE/);
  });
  it("counts days by midnight in India", () => {
    const at = (utc: string) => challengeDay("2027-01-04", Date.parse(utc));
    expect(at("2027-01-03T18:29:59Z")).toBe("Starts 4 January 2027");
    expect(at("2027-01-03T18:30:00Z")).toBe("Day 1 of 90");
    expect(at("2027-01-04T18:29:59Z")).toBe("Day 1 of 90");
    expect(at("2027-01-04T18:30:00Z")).toBe("Day 2 of 90");
    expect(at("2027-04-03T18:29:59Z")).toBe("Day 90 of 90");
    expect(at("2027-04-03T18:30:00Z")).toBe("The 90 days are over");
  });
});

describe("what the browser remembers", () => {
  it("survives a round trip and ignores anything odd", () => {
    const state = { joined: true, done: ["reply-test"], useful: { "reply-test": "somewhat" as const }, realWork: { "reply-test": "helped" as const } };
    expect(readState(`a=b; ${STATE_COOKIE}=${writeState(state)}; c=d`)).toEqual(state);
    for (const junk of ["", `${STATE_COOKIE}=`, `${STATE_COOKIE}=%`, `${STATE_COOKIE}=null`, `${STATE_COOKIE}=5`]) expect(readState(junk)).toEqual(emptyState());
    const odd = encodeURIComponent(JSON.stringify({ joined: "yes", done: [1, "<x>"], useful: { "reply-test": "x" }, realWork: 3 }));
    expect(readState(`${STATE_COOKIE}=${odd}`)).toEqual(emptyState());
  });
});
