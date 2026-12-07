// Liquidate AI proxy: a Supabase Edge Function that keeps the AI key off the phones.
// Deploy: Supabase → Edge Functions → Deploy a new function → name it "ai" → paste this file.
// Secrets (Edge Functions → Secrets):
//   GEMINI_API_KEY     free key from https://aistudio.google.com/apikey   (default provider)
//   ANTHROPIC_API_KEY  optional, paid; used instead of Gemini when AI_PROVIDER=claude
//   AI_PROVIDER        optional: "gemini" (default) or "claude"
//   GEMINI_MODELS      optional comma list, tried in order when one is busy or retired
//   CLAUDE_MODEL       optional, default claude-haiku-5-5
//   AI_DAILY_LIMIT     optional per-person requests per day, default 300
//   ALLOWED_EMAILS     comma list of emails allowed to use the SERVER key above, e.g. "me@gmail.com".
//                      Everyone else must connect their own AI key in Setup (stored encrypted in
//                      Supabase Vault, read here with the built-in service role key).
//                      Empty or missing = nobody uses the server key (safe default: sign-up is open,
//                      so a stranger's account can't spend your key). "*" = every signed-in person.
//                      Avoid "@gmail.com"-style domain entries: anyone can sign up with such an address.
// This file is plain JavaScript inside a .ts file so the same code runs in tests under Node.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DEFAULT_OPENAI = "gpt-5-mini", PROVIDERS = ["gemini", "claude", "openai"];
const DEFAULT_GEMINI = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"];
const MAX_IMAGES = 6, MAX_IMAGE_B64 = 3_000_000, MAX_PROMPT = 60_000;

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (status, code, message) => reply(status, { error: { code, message } });

// Pull the first JSON object out of model text (handles ```json fences and chatter).
export function extractJson(text) {
  const t = String(text || "").replace(/```(?:json)?/gi, "").trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}

export function validate(body) {
  if (!body || typeof body !== "object") return "Send JSON.";
  if (typeof body.prompt !== "string" || !body.prompt.trim()) return "Missing prompt.";
  if (body.prompt.length > MAX_PROMPT) return "Prompt too long.";
  const imgs = body.images ?? [];
  if (!Array.isArray(imgs) || imgs.length > MAX_IMAGES) return `Up to ${MAX_IMAGES} photos per request.`;
  for (const im of imgs) {
    if (!im || typeof im.data !== "string" || !/^image\/(jpeg|png|webp)$/.test(im.type || "")) return "Photos must be JPEG, PNG or WebP.";
    if (im.data.length > MAX_IMAGE_B64) return "A photo is too large.";
  }
  return "";
}

export function emailAllowed(email, list) {
  if (!list || !list.trim()) return false;
  if (list.trim() === "*") return true;
  const e = String(email || "").toLowerCase();
  return list.toLowerCase().split(",").map(s => s.trim()).filter(Boolean).some(r => r.startsWith("@") ? e.endsWith(r) : e === r);
}

// Gemini "thinking" can add a minute or more per item; listings don't need deep reasoning.
const thinkingFor = model => /2\.5/.test(model) ? { thinkingBudget: /lite/.test(model) ? 0 : 512 } : { thinkingLevel: "low" };
async function callGemini({ prompt, images, key, models, fetchFn, perModelMs = 55_000, totalMs = 135_000 }) {
  let last = { code: "upstream_error", message: "No Gemini model answered." };
  const t0 = Date.now();
  for (const model of models) {
    const left = totalMs - (Date.now() - t0);
    if (left < 8_000) { last = { code: "timeout", message: `The AI was too slow (tried up to ${model}).` }; break; }
    const parts = [...images.map(im => ({ inline_data: { mime_type: im.type, data: im.data } })), { text: prompt }];
    let think = true, r, j;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), Math.min(perModelMs, left));
      try {
        r = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST", signal: ac.signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 8192, ...(think ? { thinkingConfig: thinkingFor(model) } : {}) } }),
        });
      } catch (e) { r = null; last = { code: ac.signal.aborted ? "timeout" : "upstream_error", message: ac.signal.aborted ? `${model} took too long.` : String(e?.message || e) }; }
      finally { clearTimeout(timer); }
      if (!r) break;
      j = await r.json().catch(() => null);
      // Older or newer models may not take the thinking setting: retry once without it.
      if (r.status === 400 && think && /thinking/i.test(j?.error?.message || "")) { think = false; continue; }
      break;
    }
    if (!r) continue;
    if (r.status === 404 || r.status === 429 || r.status >= 500) {
      last = r.status === 429 ? { code: "rate_limited", message: "Free AI limit reached for now." } : { code: "upstream_error", message: `${model} answered ${r.status}` };
      continue;
    }
    if (!r.ok) {
      const msg = j?.error?.message || `Gemini error ${r.status}`;
      if (r.status === 400 && /image|inline_data|mime/i.test(msg)) return { error: { code: "image_rejected", message: msg } };
      if (r.status === 400 || r.status === 403) return { error: { code: /api key/i.test(msg) ? "ai_not_configured" : "upstream_error", message: msg } };
      last = { code: "upstream_error", message: msg }; continue;
    }
    const cand = j?.candidates?.[0];
    if (!cand || cand.finishReason === "SAFETY" || j?.promptFeedback?.blockReason) return { error: { code: "refused", message: "The AI declined this one." } };
    const text = (cand.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
    const json = extractJson(text);
    if (!json) { last = { code: "invalid_json", message: cand.finishReason === "MAX_TOKENS" ? "Answer was cut off." : "Garbled answer." }; continue; }
    return { json, model };
  }
  return { error: last };
}

async function callOpenAI({ prompt, images, key, model, fetchFn }) {
  let r;
  try {
    r = await fetchFn("https://api.openai.com/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, response_format: { type: "json_object" }, messages: [{ role: "user", content: [{ type: "text", text: prompt + "\n\nReply with the JSON only." }, ...images.map(im => ({ type: "image_url", image_url: { url: `data:${im.type};base64,${im.data}` } }))] }] }),
    });
  } catch (e) { return { error: { code: "upstream_error", message: String(e?.message || e) } }; }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = j?.error?.message || `OpenAI error ${r.status}`;
    return { error: { code: r.status === 401 ? "bad_key" : r.status === 429 ? "rate_limited" : r.status === 400 && /image/i.test(msg) ? "image_rejected" : "upstream_error", message: msg.slice(0, 300) } };
  }
  const json = extractJson(j?.choices?.[0]?.message?.content || "");
  return json ? { json, model } : { error: { code: "invalid_json", message: "Garbled answer." } };
}

async function callClaude({ prompt, images, key, model, makeClient }) {
  const client = await makeClient(key);
  let msg;
  try {
    msg = await client.messages.create({
      model,
      max_tokens: 16000,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: [...images.map(im => ({ type: "image", source: { type: "base64", media_type: im.type, data: im.data } })), { type: "text", text: prompt + "\n\nReply with the JSON only." }] }],
    });
  } catch (e) {
    const s = e?.status;
    return { error: { code: s === 429 || s === 529 ? "rate_limited" : s === 401 ? "ai_not_configured" : s === 400 && /image/i.test(e?.message || "") ? "image_rejected" : "upstream_error", message: String(e?.message || e).slice(0, 300) } };
  }
  if (msg.stop_reason === "refusal") return { error: { code: "refused", message: "The AI declined this one." } };
  const text = (msg.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  const json = extractJson(text);
  return json ? { json, model } : { error: { code: "invalid_json", message: "Garbled answer." } };
}

// deps lets tests swap the network: { env, fetchFn, makeClient }
export async function handle(req, deps) {
  const { fetchFn = fetch } = deps;
  // Trim pasted secrets: a stray space or newline makes Google say "API key not valid".
  const env = Object.fromEntries(Object.entries(deps.env || {}).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "bad_request", "POST only.");
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const base = env.SUPABASE_URL, anon = env.SUPABASE_ANON_KEY;
  if (!token || !base || !anon) return fail(401, "session_expired", "Sign in again.");
  // Who is this? Asking Supabase Auth verifies the token for us.
  const u = await fetchFn(`${base}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null);
  const user = u && u.ok ? await u.json().catch(() => null) : null;
  if (!user?.id) return fail(401, "session_expired", "Sign in again.");
  const serverOk = emailAllowed(user.email, env.ALLOWED_EMAILS);

  let body;
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Send JSON."); }

  // The person's own key, if they connected one (decrypted from Vault; only the service role can read it).
  let own = null;
  if (env.SUPABASE_SERVICE_ROLE_KEY) {
    const k = await fetchFn(`${base}/rest/v1/rpc/ai_key_for`, {
      method: "POST", headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_user: user.id }),
    }).catch(() => null);
    const kj = k && k.ok ? await k.json().catch(() => null) : null;
    if (kj && kj.key && PROVIDERS.includes(kj.provider)) own = kj;
  }
  if (body && body.status === true) return reply(200, { own: own ? { provider: own.provider, model: own.model || "" } : null, server: serverOk });
  if (!own && !serverOk) return fail(403, "needs_own_key", "Connect your own AI key in Setup to unlock AI features.");

  const bad = validate(body);
  if (bad) return fail(400, "bad_request", bad);

  // Count server-key requests against the person's daily limit (also checks they're in a household).
  if (!own) {
  const limit = Math.max(1, Number(env.AI_DAILY_LIMIT) || 300);
  const b = await fetchFn(`${base}/rest/v1/rpc/bump_ai_usage`, {
    method: "POST", headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_limit: limit }),
  }).catch(() => null);
  if (!b) return fail(502, "upstream_error", "Couldn't reach the database.");
  if (!b.ok) {
    const t = await b.text().catch(() => "");
    if (/P0003|limit/i.test(t)) return fail(429, "rate_limited", `Daily AI limit (${limit}) reached. It resets at midnight UTC.`);
    if (/household/i.test(t)) return fail(403, "not_granted", "Join or start a household first.");
    return fail(502, "upstream_error", "Usage check failed.");
  }
  }

  const images = body.images || [];
  const makeClient = deps.makeClient || (async key => { const { default: Anthropic } = await import("npm:@anthropic-ai/sdk"); return new Anthropic({ apiKey: key }); });
  let out;
  if (own) {
    if (own.provider === "claude") out = await callClaude({ prompt: body.prompt, images, key: own.key, model: own.model || env.CLAUDE_MODEL || "claude-haiku-5-5", makeClient });
    else if (own.provider === "openai") out = await callOpenAI({ prompt: body.prompt, images, key: own.key, model: own.model || DEFAULT_OPENAI, fetchFn });
    else out = await callGemini({ prompt: body.prompt, images, key: own.key, models: own.model ? [own.model, ...DEFAULT_GEMINI] : DEFAULT_GEMINI, fetchFn, ...(deps.geminiTiming || {}) });
    if (out.error && out.error.code === "ai_not_configured") out.error.code = "bad_key";
    if (out.error) return reply({ rate_limited: 429, refused: 422, image_rejected: 400, bad_key: 400 }[out.error.code] || 502, { error: out.error });
    return reply(200, { json: out.json, model: out.model, own: true });
  }
  const provider = (env.AI_PROVIDER || (env.GEMINI_API_KEY ? "gemini" : env.ANTHROPIC_API_KEY ? "claude" : "")).toLowerCase();
  if (provider === "claude") {
    if (!env.ANTHROPIC_API_KEY) return fail(500, "ai_not_configured", "ANTHROPIC_API_KEY isn't set.");
    out = await callClaude({ prompt: body.prompt, images, key: env.ANTHROPIC_API_KEY, model: env.CLAUDE_MODEL || "claude-haiku-5-5", makeClient });
  } else if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) return fail(500, "ai_not_configured", "GEMINI_API_KEY isn't set.");
    const models = (env.GEMINI_MODELS || "").split(",").map(s => s.trim()).filter(Boolean);
    out = await callGemini({ prompt: body.prompt, images, key: env.GEMINI_API_KEY, models: models.length ? models : DEFAULT_GEMINI, fetchFn, ...(deps.geminiTiming || {}) });
  } else return fail(500, "ai_not_configured", "No AI key is set on the server.");

  if (out.error) {
    const status = { rate_limited: 429, refused: 422, image_rejected: 400, invalid_json: 502, ai_not_configured: 500, timeout: 504 }[out.error.code] || 502;
    return reply(status, { error: out.error });
  }
  return reply(200, { json: out.json, model: out.model });
}

if (typeof Deno !== "undefined") {
  Deno.serve(req => handle(req, { env: Deno.env.toObject() }));
}
