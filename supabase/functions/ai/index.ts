// Liquidate AI proxy: a Supabase Edge Function that keeps the AI key off the phones.
// Deploy: Supabase → Edge Functions → Deploy a new function → name it "ai" → paste this file.
// Secrets (Edge Functions → Secrets):
//   GEMINI_API_KEY     free key from https://aistudio.google.com/apikey   (default provider)
//   ANTHROPIC_API_KEY  optional, paid; used instead of Gemini when AI_PROVIDER=claude
//   AI_PROVIDER        optional: "gemini" (default) or "claude"
//   GEMINI_MODELS      optional comma list, tried in order when one is busy or retired
//   CLAUDE_MODEL       optional, default claude-haiku-5-5
//   AI_DAILY_LIMIT     optional per-person requests per day, default 300
//   ALLOWED_EMAILS     optional comma list of emails or @domains allowed to use AI
// This file is plain JavaScript inside a .ts file so the same code runs in tests under Node.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DEFAULT_GEMINI = ["gemini-flash-latest", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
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
  if (!list || !list.trim()) return true;
  const e = String(email || "").toLowerCase();
  return list.toLowerCase().split(",").map(s => s.trim()).filter(Boolean).some(r => r.startsWith("@") ? e.endsWith(r) : e === r);
}

async function callGemini({ prompt, images, key, models, fetchFn }) {
  let last = { code: "upstream_error", message: "No Gemini model answered." };
  for (const model of models) {
    const parts = [...images.map(im => ({ inline_data: { mime_type: im.type, data: im.data } })), { text: prompt }];
    let r;
    try {
      r = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 16384 } }),
      });
    } catch (e) { last = { code: "upstream_error", message: String(e?.message || e) }; continue; }
    if (r.status === 404 || r.status === 429 || r.status >= 500) {
      last = r.status === 429 ? { code: "rate_limited", message: "Free AI limit reached for now." } : { code: "upstream_error", message: `${model} answered ${r.status}` };
      continue;
    }
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = j?.error?.message || `Gemini error ${r.status}`;
      if (r.status === 400 && /image|inline_data|mime/i.test(msg)) return { error: { code: "image_rejected", message: msg } };
      if (r.status === 400 || r.status === 403) return { error: { code: /api key/i.test(msg) ? "ai_not_configured" : "upstream_error", message: msg } };
      last = { code: "upstream_error", message: msg }; continue;
    }
    const cand = j?.candidates?.[0];
    if (!cand || cand.finishReason === "SAFETY" || j?.promptFeedback?.blockReason) return { error: { code: "refused", message: "The AI declined this one." } };
    const text = (cand.content?.parts || []).map(p => p.text || "").join("");
    const json = extractJson(text);
    if (!json) { last = { code: "invalid_json", message: "Garbled answer." }; continue; }
    return { json, model };
  }
  return { error: last };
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
  const { env, fetchFn = fetch } = deps;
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
  if (!emailAllowed(user.email, env.ALLOWED_EMAILS)) return fail(403, "not_granted", "This account isn't on the AI allow list.");

  let body;
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Send JSON."); }
  const bad = validate(body);
  if (bad) return fail(400, "bad_request", bad);

  // Count this request against the person's daily limit (also checks they're in a household).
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

  const images = body.images || [];
  const provider = (env.AI_PROVIDER || (env.GEMINI_API_KEY ? "gemini" : env.ANTHROPIC_API_KEY ? "claude" : "")).toLowerCase();
  let out;
  if (provider === "claude") {
    if (!env.ANTHROPIC_API_KEY) return fail(500, "ai_not_configured", "ANTHROPIC_API_KEY isn't set.");
    const makeClient = deps.makeClient || (async key => { const { default: Anthropic } = await import("npm:@anthropic-ai/sdk"); return new Anthropic({ apiKey: key }); });
    out = await callClaude({ prompt: body.prompt, images, key: env.ANTHROPIC_API_KEY, model: env.CLAUDE_MODEL || "claude-haiku-5-5", makeClient });
  } else if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) return fail(500, "ai_not_configured", "GEMINI_API_KEY isn't set.");
    const models = (env.GEMINI_MODELS || "").split(",").map(s => s.trim()).filter(Boolean);
    out = await callGemini({ prompt: body.prompt, images, key: env.GEMINI_API_KEY, models: models.length ? models : DEFAULT_GEMINI, fetchFn });
  } else return fail(500, "ai_not_configured", "No AI key is set on the server.");

  if (out.error) {
    const status = { rate_limited: 429, refused: 422, image_rejected: 400, invalid_json: 502, ai_not_configured: 500 }[out.error.code] || 502;
    return reply(status, { error: out.error });
  }
  return reply(200, { json: out.json, model: out.model });
}

if (typeof Deno !== "undefined") {
  Deno.serve(req => handle(req, { env: Deno.env.toObject() }));
}
