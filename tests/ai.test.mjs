// Unit tests for the AI proxy (supabase/functions/ai/index.ts) with the network faked.
import test from "node:test";
import assert from "node:assert/strict";
import { handle, extractJson, validate, emailAllowed } from "../supabase/functions/ai/index.ts";

const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "g", ALLOWED_EMAILS: "sam@example.com" };
const json = (status, body) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const req = (body, token = "tok") => new Request("https://fn/ai", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
function fakeNet({ user = { id: "u1", email: "sam@example.com" }, bump = json(200, 1), gemini = [], own = null, openai = [] } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/auth/v1/user")) return user ? json(200, user) : json(401, { msg: "bad jwt" });
    if (url.includes("/rpc/ai_key_for")) { assert.equal(init.headers.apikey, "svc"); return json(200, own); }
    if (url.includes("api.openai.com")) { const r = openai.shift(); if (!r) throw new Error("unexpected openai call"); return typeof r === "function" ? r(url, init) : r; }
    if (url.includes("/rpc/bump_ai_usage")) return typeof bump === "function" ? bump(init) : bump.clone();
    if (url.includes("generativelanguage")) { const r = gemini.shift(); if (!r) throw new Error("unexpected gemini call"); return typeof r === "function" ? r(url, init) : r; }
    throw new Error("unexpected " + url);
  };
  return { fetchFn, calls };
}
const okGemini = obj => json(200, { candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(obj) + "\n```" }] }, finishReason: "STOP" }] });

test("extractJson handles fences and chatter", () => {
  assert.deepEqual(extractJson('Sure! {"a":1} hope that helps'), { a: 1 });
  assert.deepEqual(extractJson("```json\n{\"b\":[1,2]}\n```"), { b: [1, 2] });
  assert.equal(extractJson("nope"), null);
});
test("validate rejects junk", () => {
  assert.match(validate(null), /JSON/);
  assert.match(validate({ prompt: "" }), /prompt/);
  assert.match(validate({ prompt: "x", images: Array(7).fill({ type: "image/jpeg", data: "a" }) }), /Up to/);
  assert.match(validate({ prompt: "x", images: [{ type: "image/gif", data: "a" }] }), /JPEG/);
  assert.equal(validate({ prompt: "x", images: [{ type: "image/jpeg", data: "abc" }] }), "");
});
test("allow list", () => {
  assert.ok(!emailAllowed("a@b.com", ""), "empty list shares the server key with nobody");
  assert.ok(!emailAllowed("a@b.com", undefined));
  assert.ok(emailAllowed("a@b.com", "*"));
  assert.ok(emailAllowed("A@Fam.com", "@fam.com"));
  assert.ok(!emailAllowed("x@evil.com", "sam@x.com, @fam.com"));
});
test("CORS preflight", async () => {
  const r = await handle(new Request("https://fn/ai", { method: "OPTIONS" }), { env: ENV });
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
});
test("no token → session_expired", async () => {
  const r = await handle(new Request("https://fn/ai", { method: "POST", body: "{}" }), { env: ENV, fetchFn: fakeNet().fetchFn });
  assert.equal(r.status, 401); assert.equal((await r.json()).error.code, "session_expired");
});
test("invalid token → session_expired", async () => {
  const r = await handle(req({ prompt: "hi" }), { env: ENV, fetchFn: fakeNet({ user: null }).fetchFn });
  assert.equal((await r.json()).error.code, "session_expired");
});
test("allow list blocks other emails", async () => {
  const r = await handle(req({ prompt: "hi" }), { env: { ...ENV, ALLOWED_EMAILS: "@fam.com" }, fetchFn: fakeNet().fetchFn });
  assert.equal(r.status, 403);
});
test("no allow list → a stranger's account can't use the server key", async () => {
  const net = fakeNet({ user: { id: "s1", email: "stranger@example.net" } });
  const r = await handle(req({ prompt: "hi" }), { env: { ...ENV, ALLOWED_EMAILS: "" }, fetchFn: net.fetchFn });
  assert.equal(r.status, 403); assert.equal((await r.json()).error.code, "needs_own_key");
  assert.ok(!net.calls.some(c => /generativelanguage|bump_ai_usage/.test(c.url)), "no AI or usage call made");
});
test("happy path: images go to Gemini inline, JSON comes back", async () => {
  const net = fakeNet({ gemini: [okGemini({ title: "Fender Blues Jr" })] });
  const r = await handle(req({ prompt: "write it", images: [{ type: "image/jpeg", data: "QUJD" }] }), { env: ENV, fetchFn: net.fetchFn });
  const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.json.title, "Fender Blues Jr"); assert.equal(j.model, "gemini-flash-latest");
  const g = JSON.parse(net.calls.find(c => c.url.includes("generativelanguage")).init.body);
  assert.equal(g.contents[0].parts[0].inline_data.data, "QUJD");
  assert.equal(g.generationConfig.responseMimeType, "application/json");
  assert.equal(net.calls.find(c => c.url.includes("generativelanguage")).init.headers["x-goog-api-key"], "g");
});
test("falls back through models on 404 / 429", async () => {
  const net = fakeNet({ gemini: [json(404, {}), json(429, {}), okGemini({ ok: 1 })] });
  const r = await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn });
  assert.equal((await r.json()).model, "gemini-2.5-flash");
});
test("all models busy → rate_limited 429", async () => {
  const net = fakeNet({ gemini: [json(429, {}), json(429, {}), json(429, {}), json(429, {})] });
  const r = await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn });
  assert.equal(r.status, 429); assert.equal((await r.json()).error.code, "rate_limited");
});
test("custom model list is honored", async () => {
  const net = fakeNet({ gemini: [(url) => { assert.match(url, /my-model/); return okGemini({ a: 1 }); }] });
  const r = await handle(req({ prompt: "x" }), { env: { ...ENV, GEMINI_MODELS: "my-model" }, fetchFn: net.fetchFn });
  assert.equal(r.status, 200);
});
test("safety block → refused", async () => {
  const net = fakeNet({ gemini: [json(200, { candidates: [{ finishReason: "SAFETY", content: { parts: [] } }] })] });
  assert.equal((await (await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn })).json()).error.code, "refused");
});
test("bad API key → ai_not_configured", async () => {
  const net = fakeNet({ gemini: [json(400, { error: { message: "API key not valid" } })] });
  assert.equal((await (await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn })).json()).error.code, "ai_not_configured");
});
test("daily limit → rate_limited with message", async () => {
  const net = fakeNet({ bump: json(400, { code: "P0003", message: "Daily AI limit reached" }) });
  const r = await handle(req({ prompt: "x" }), { env: { ...ENV, AI_DAILY_LIMIT: "5" }, fetchFn: net.fetchFn });
  assert.equal(r.status, 429); assert.match((await r.json()).error.message, /\(5\)/);
});
test("not in a household → not_granted", async () => {
  const net = fakeNet({ bump: json(403, { message: "Join or start a household first" }) });
  assert.equal((await (await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn })).json()).error.code, "not_granted");
});
test("no keys at all → ai_not_configured", async () => {
  const r = await handle(req({ prompt: "x" }), { env: { SUPABASE_URL: ENV.SUPABASE_URL, SUPABASE_ANON_KEY: "anon", ALLOWED_EMAILS: "sam@example.com" }, fetchFn: fakeNet().fetchFn });
  assert.equal((await r.json()).error.code, "ai_not_configured");
});
test("Claude provider sends base64 images and parses JSON", async () => {
  let sent;
  const makeClient = async key => ({ messages: { create: async p => { sent = { key, p }; return { stop_reason: "end_turn", content: [{ type: "text", text: '{"title":"Desk"}' }] }; } } });
  const r = await handle(req({ prompt: "x", images: [{ type: "image/jpeg", data: "QUJD" }] }), { env: { ...ENV, AI_PROVIDER: "claude", ANTHROPIC_API_KEY: "k" }, fetchFn: fakeNet().fetchFn, makeClient });
  const j = await r.json();
  assert.equal(j.json.title, "Desk"); assert.equal(sent.key, "k"); assert.equal(sent.p.model, "claude-haiku-5-5");
  assert.deepEqual(sent.p.messages[0].content[0], { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } });
});
test("Claude refusal and 429", async () => {
  const mk = res => async () => ({ messages: { create: async () => { if (res instanceof Error) throw res; return res; } } });
  const env = { ...ENV, AI_PROVIDER: "claude", ANTHROPIC_API_KEY: "k" };
  let r = await handle(req({ prompt: "x" }), { env, fetchFn: fakeNet().fetchFn, makeClient: mk({ stop_reason: "refusal", content: [] }) });
  assert.equal((await r.json()).error.code, "refused");
  r = await handle(req({ prompt: "x" }), { env, fetchFn: fakeNet().fetchFn, makeClient: mk(Object.assign(new Error("busy"), { status: 429 })) });
  assert.equal(r.status, 429);
});

const SVC = { ...ENV, SUPABASE_SERVICE_ROLE_KEY: "svc", ALLOWED_EMAILS: "sam@example.com" };
test("others without their own key are locked out of the server key", async () => {
  const r = await handle(req({ prompt: "x" }), { env: SVC, fetchFn: fakeNet({ user: { id: "u2", email: "friend@example.com" } }).fetchFn });
  assert.equal(r.status, 403); assert.equal((await r.json()).error.code, "needs_own_key");
});
test("status tells the app which AI it will use, without the key", async () => {
  let j = await (await handle(req({ status: true }), { env: SVC, fetchFn: fakeNet({ user: { id: "u2", email: "friend@example.com" } }).fetchFn })).json();
  assert.deepEqual(j, { own: null, server: false });
  j = await (await handle(req({ status: true }), { env: SVC, fetchFn: fakeNet({ own: { provider: "gemini", model: "", key: "SECRET" } }).fetchFn })).json();
  assert.deepEqual(j, { own: { provider: "gemini", model: "" }, server: true });
  assert.ok(!JSON.stringify(j).includes("SECRET"));
});
test("own Gemini key is used instead of the server key, with no daily cap", async () => {
  const net = fakeNet({ user: { id: "u2", email: "friend@example.com" }, own: { provider: "gemini", model: "", key: "MINE" }, gemini: [(url, init) => { assert.equal(init.headers["x-goog-api-key"], "MINE"); return okGemini({ ok: 1 }); }] });
  const r = await handle(req({ prompt: "x" }), { env: SVC, fetchFn: net.fetchFn });
  assert.equal(r.status, 200); assert.equal((await r.json()).own, true);
  assert.ok(!net.calls.some(c => c.url.includes("bump_ai_usage")));
});
test("own OpenAI key works and a rejected key says so", async () => {
  const ok = fakeNet({ user: { id: "u2", email: "f@x.com" }, own: { provider: "openai", model: "", key: "sk-mine" }, openai: [(url, init) => { assert.equal(init.headers.Authorization, "Bearer sk-mine"); const b = JSON.parse(init.body); assert.equal(b.model, "gpt-5-mini"); assert.equal(b.messages[0].content[1].type, "image_url"); return json(200, { choices: [{ message: { content: '{"title":"Amp"}' } }] }); }] });
  let r = await handle(req({ prompt: "x", images: [{ type: "image/jpeg", data: "QUJD" }] }), { env: SVC, fetchFn: ok.fetchFn });
  assert.deepEqual((await r.json()).json, { title: "Amp" });
  const bad = fakeNet({ user: { id: "u2", email: "f@x.com" }, own: { provider: "openai", model: "", key: "sk-bad" }, openai: [json(401, { error: { message: "Incorrect API key" } })] });
  r = await handle(req({ prompt: "x" }), { env: SVC, fetchFn: bad.fetchFn });
  assert.equal((await r.json()).error.code, "bad_key");
});
test("own Gemini key that Google rejects is reported as the person's key", async () => {
  const net = fakeNet({ own: { provider: "gemini", model: "", key: "BAD" }, gemini: [json(400, { error: { message: "API key not valid. Please pass a valid API key." } })] });
  const j = await (await handle(req({ prompt: "x" }), { env: SVC, fetchFn: net.fetchFn })).json();
  assert.equal(j.error.code, "bad_key"); assert.match(j.error.message, /API key not valid/);
});
test("a slow model is cut off and the next one answers", async () => {
  const slow = (url, init) => new Promise((res, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  const net = fakeNet({ gemini: [slow, (url, init) => { assert.match(url, /flash-lite-latest/); assert.equal(JSON.parse(init.body).generationConfig.thinkingConfig.thinkingLevel, "low"); return okGemini({ title: "Router" }); }] });
  const { handle: h } = await import("../supabase/functions/ai/index.ts");
  const t0 = Date.now();
  const r = await h(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn, geminiTiming: { perModelMs: 200 } });
  assert.equal((await r.json()).json.title, "Router"); assert.ok(Date.now() - t0 < 2000);
});
test("a model that rejects the thinking setting is retried without it", async () => {
  const net = fakeNet({ gemini: [json(400, { error: { message: "Thinking is not supported by this model." } }), (url, init) => { assert.equal(JSON.parse(init.body).generationConfig.thinkingConfig, undefined); return okGemini({ ok: 1 }); }] });
  const r = await handle(req({ prompt: "x" }), { env: ENV, fetchFn: net.fetchFn });
  assert.equal(r.status, 200);
});
