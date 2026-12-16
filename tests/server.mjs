// Test server: serves public/ and a fake backend at /mock that enforces the same access rules as
// supabase/schema.sql (owner / approved member / pending / stranger). Also fakes the AI proxy.
// Run: node tests/server.mjs [port]   (Playwright starts it automatically)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../public");
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json", ".svg": "image/svg+xml"};

let S;
function reset(){ S = {users: {}, tokens: {}, hh: {}, members: {}, docs: {}, files: {}, ver: {}, ai: {mode: "", calls: [], perUser: {}, keys: {}, byoOnly: false}, aiLimit: 300, inviteOnly: false, invites: {}}; }
reset();
const id = () => crypto.randomUUID();
const code = () => Array.from({length: 8}, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[crypto.randomInt(31)]).join("");
const bump = hh => { S.ver[hh] = (S.ver[hh] || 0) + 1; };
const mkey = (hh, uid) => hh + "|" + uid;
const isOwner = (uid, hh) => S.hh[hh]?.owner === uid;
const isMember = (uid, hh) => S.members[mkey(hh, uid)]?.status === "approved";
const memberPath = uid => `fam/${uid}/items`;
class E extends Error { constructor(status, message, code){ super(message); this.status = status; this.code = code; } }

const api = {
  "/auth/signup"(b){
    const email = String(b.email || "").toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new E(400, "Invalid email");
    if (String(b.password || "").length < 8) throw new E(400, "Password should be at least 8 characters");
    if (Object.values(S.users).some(u => u.email === email)) throw new E(400, "User already registered");
    const inv = String(b.invite || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (S.inviteOnly) {
      const iv = S.invites[inv];
      if (iv && !iv.used) iv.used = true;
      else if (!(inv && Object.values(S.hh).some(h => h.code === inv))) throw new E(500, "Database error saving new user");
    }
    const u = {uid: id(), email, pw: b.password}; S.users[u.uid] = u;
    const token = id(); S.tokens[token] = u.uid; return {uid: u.uid, email, token};
  },
  "/auth/signin"(b){
    const u = Object.values(S.users).find(x => x.email === String(b.email || "").toLowerCase() && x.pw === b.password);
    if (!u) throw new E(400, "Invalid login credentials");
    const token = id(); S.tokens[token] = u.uid; return {uid: u.uid, email: u.email, token};
  },
  "/auth/recover"(b){
    const u = Object.values(S.users).find(x => x.email === String(b.email || "").toLowerCase());
    if (u) { const t = id(); (S.recover ||= {})[t] = u.uid; S.lastRecover = t; } return {};
  },
  "/auth/redeem"(b){
    const uid = (S.recover || {})[b.t]; if (!uid) throw new E(400, "Link expired"); delete S.recover[b.t];
    const token = id(); S.tokens[token] = uid; return {uid, email: S.users[uid].email, token};
  },
  "/auth/password"(b, uid){
    if (String(b.password || "").length < 8) throw new E(400, "Password should be at least 8 characters");
    S.users[uid].pw = b.password; return {};
  },
  "/hh/mine"(b, uid){
    return Object.values(S.members).filter(m => m.uid === uid).map(m => ({id: m.hh, myName: m.name, role: m.role, status: m.status, name: S.hh[m.hh].name, code: S.hh[m.hh].code, owner: S.hh[m.hh].owner}));
  },
  "/app/invite"(b, uid){
    if (!Object.values(S.hh).some(h => h.owner === uid)) throw new E(403, "Only a household owner can invite people");
    const c = code(); S.invites[c] = {by: uid, used: false}; return {code: c};
  },
  "/account/delete"(b, uid){
    for (const h of Object.values(S.hh)) if (h.owner === uid) {
      for (const k of Object.keys(S.members)) if (S.members[k].hh === h.id) delete S.members[k];
      for (const k of Object.keys(S.docs)) if (S.docs[k].hh === h.id) delete S.docs[k];
      for (const f of Object.keys(S.files)) if (f.startsWith(h.id + "/")) delete S.files[f];
      delete S.hh[h.id]; bump(h.id);
    }
    for (const k of Object.keys(S.members)) if (S.members[k].uid === uid) { bump(S.members[k].hh); delete S.members[k]; }
    for (const k of Object.keys(S.docs)) if (S.docs[k].path === memberPath(uid)) delete S.docs[k];
    for (const f of Object.keys(S.files)) if (f.split("/")[1] === uid) delete S.files[f];
    delete S.ai.keys[uid]; delete S.users[uid];
    for (const t of Object.keys(S.tokens)) if (S.tokens[t] === uid) delete S.tokens[t];
    return {};
  },
  "/hh/create"(b, uid){
    const h = {id: id(), name: String(b.name || "Our household").slice(0, 60), owner: uid, code: code()}; S.hh[h.id] = h;
    S.members[mkey(h.id, uid)] = {hh: h.id, uid, name: String(b.myName || "Owner").slice(0, 40), role: "owner", status: "approved", joined: Date.now()};
    bump(h.id); return {id: h.id};
  },
  "/hh/join"(b, uid){
    const c = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const h = Object.values(S.hh).find(x => x.code === c); if (!h) throw new E(400, "That code doesn't match a household");
    const k = mkey(h.id, uid), m = S.members[k];
    if (m) { m.name = String(b.myName || m.name).slice(0, 40); if (m.status === "denied") m.status = "pending"; }
    else S.members[k] = {hh: h.id, uid, name: String(b.myName || "Family member").slice(0, 40), role: "member", status: "pending", joined: Date.now()};
    bump(h.id); return {household_id: h.id, name: h.name, status: S.members[k].status, role: S.members[k].role};
  },
  "/hh/members"(b, uid){
    if (!isOwner(uid, b.hh)) return Object.values(S.members).filter(m => m.hh === b.hh && m.uid === uid).map(m => ({uid: m.uid, name: m.name, role: m.role, status: m.status, joined: m.joined}));
    return Object.values(S.members).filter(m => m.hh === b.hh).map(m => ({uid: m.uid, name: m.name, role: m.role, status: m.status, joined: m.joined}));
  },
  "/hh/status"(b, uid){
    const m = S.members[mkey(b.hh, b.uid)];
    if (!m || !isOwner(uid, b.hh) || m.role === "owner") throw new E(403, "Only the owner can approve people");
    if (!["approved", "denied", "pending"].includes(b.status)) throw new E(400, "bad status");
    m.status = b.status; bump(b.hh); return {};
  },
  "/hh/remove"(b, uid){
    const m = S.members[mkey(b.hh, b.uid)];
    if (m && m.role !== "owner" && (b.uid === uid || isOwner(uid, b.hh))) { delete S.members[mkey(b.hh, b.uid)]; bump(b.hh); }
    return {};
  },
  "/hh/rename-me"(b, uid){ const m = S.members[mkey(b.hh, uid)]; if (m) { m.name = String(b.name).slice(0, 40); bump(b.hh); } return {}; },
  "/hh/rename"(b, uid){ if (!isOwner(uid, b.hh)) throw new E(403, "not owner"); S.hh[b.hh].name = String(b.name).slice(0, 60); return {}; },
  "/hh/rotate"(b, uid){ if (!isOwner(uid, b.hh)) throw new E(403, "Only the owner can do that"); S.hh[b.hh].code = code(); return {code: S.hh[b.hh].code}; },
  "/docs/list"(b, uid){
    const ok = isOwner(uid, b.hh) || (isMember(uid, b.hh) && (b.path === memberPath(uid) || b.path === "prefs"));
    if (!ok) return [];
    return Object.values(S.docs).filter(d => d.hh === b.hh && d.path === b.path).map(d => ({id: d.id, data: d.data}));
  },
  "/docs/upsert"(b, uid){
    const ok = isOwner(uid, b.hh) || (isMember(uid, b.hh) && b.path === memberPath(uid));
    if (!ok) throw new E(403, "new row violates row-level security policy", "42501");
    if (JSON.stringify(b.data).length >= 400000) throw new E(400, "violates check constraint", "23514");
    S.docs[`${b.hh}|${b.path}|${b.id}`] = {hh: b.hh, path: b.path, id: b.id, data: b.data, by: uid, at: Date.now()}; bump(b.hh); return {};
  },
  "/docs/delete"(b, uid){
    const ok = isOwner(uid, b.hh) || (isMember(uid, b.hh) && b.path === memberPath(uid));
    if (ok) { delete S.docs[`${b.hh}|${b.path}|${b.id}`]; bump(b.hh); }
    return {};
  },
  "/version"(b){ return {v: S.ver[b.hh] || 0}; },
  "/storage/upload"(b, uid){
    const [hh, owner, file] = String(b.path).split("/");
    if (!file || owner !== uid || !(isOwner(uid, hh) || isMember(uid, hh))) throw new E(403, "Unauthorized");
    if (b.b64.length > 8_400_000) throw new E(413, "The object exceeded the maximum allowed size");
    S.files[b.path] = {type: b.type, b64: b.b64}; return {};
  },
  "/storage/download"(b, uid){
    const [hh, owner] = String(b.path).split("/");
    if (!(isOwner(uid, hh) || (owner === uid && isMember(uid, hh)))) throw new E(403, "Unauthorized");
    const f = S.files[b.path]; if (!f) throw new E(404, "Object not found"); return f;
  },
  "/storage/sign"(b, uid){
    const [hh, owner] = String(b.path).split("/");
    if (!(isOwner(uid, hh) || (owner === uid && isMember(uid, hh)))) throw new E(403, "Unauthorized");
    if (!S.files[b.path]) throw new E(404, "Object not found");
    return {url: `https://photos.example.test/${b.path}?token=t&expires=${Number(b.secs) || 60}`};
  },
  "/storage/remove"(b, uid){
    const [hh, owner] = String(b.path).split("/");
    if (isOwner(uid, hh) || (owner === uid && isMember(uid, hh))) delete S.files[b.path]; return {};
  },
  "/ai/key/set"(b, uid){
    const k = String(b.key || "").trim();
    if (!["gemini", "claude", "openai"].includes(b.provider)) throw new E(400, "Pick Gemini, Claude or OpenAI", "22023");
    if (k.length < 20 || k.length > 300 || /\s/.test(k)) throw new E(400, "That does not look like an API key", "22023");
    S.ai.keys[uid] = {provider: b.provider, key: k, model: String(b.model || "").slice(0, 60)};
    return {provider: b.provider, hint: k.slice(-4), model: S.ai.keys[uid].model};
  },
  "/ai/key/clear"(b, uid){ delete S.ai.keys[uid]; return {}; },
  "/ai/key/mine"(b, uid){ const k = S.ai.keys[uid]; return {key: k ? {provider: k.provider, hint: k.key.slice(-4), model: k.model} : null}; },
  "/ai"(b, uid){
    const own = S.ai.keys[uid] || null, server = !S.ai.byoOnly || S.users[uid]?.email === S.ai.serverEmail;
    if (b.status === true) return {own: own ? {provider: own.provider, model: own.model} : null, server};
    if (!own && !server) throw new E(403, "Connect your own AI key in Setup to unlock AI features.", "needs_own_key");
    if (own && own.key.includes("BAD")) throw new E(400, "API key not valid", "bad_key");
    if (!Object.values(S.members).some(m => m.uid === uid && m.status === "approved")) throw new E(403, "Join or start a household first", "not_granted");
    const n = (S.ai.perUser[uid] = (S.ai.perUser[uid] || 0) + 1);
    if (n > S.aiLimit) throw new E(429, "Daily AI limit reached", "rate_limited");
    if (S.ai.failMatch && String(b.prompt).includes(S.ai.failMatch) && S.ai.failTimes > 0) { S.ai.failTimes--; throw new E(S.ai.failCode === "timeout" ? 504 : 400, "mock failure", S.ai.failCode || "bad_request"); }
    const imgs = Array.isArray(b.images) ? b.images : [];
    const wide = imgs.map(i => { const d = jpegSize(i.data); return d ? d.w / d.h > 2 : false; });   // the "group photo" fixture (pedals.jpg) is the only wide one
    S.ai.calls.push({uid, wide: wide.indexOf(true) + 1, head: String(b.prompt).slice(0, 120), n: imgs.length, bytes: imgs.reduce((a, i) => a + i.data.length, 0), types: imgs.map(i => i.type), box: /ORIGINAL BOX: INCLUDED|ORIGINAL retail box is included/.test(String(b.prompt)), sealed: /FACTORY SEALED/.test(String(b.prompt)), solo: /PRICE THIS ITEM ON ITS OWN/.test(String(b.prompt)), hints: (String(b.prompt).match(/SELLER HINTS[^\n]*/) || [""])[0], local: /LOCAL PICKUP ONLY/.test(String(b.prompt))});
    if (S.ai.mode) { const m = S.ai.mode; if (!m.endsWith("!")) S.ai.mode = ""; throw new E(m.startsWith("rate") ? 429 : 502, "mock " + m, m.replace("!", "")); }
    return {json: fakeAi(String(b.prompt), imgs.length, wide.indexOf(true) + 1), model: "mock"};
  }
};

// Width and height from a base64 JPEG's SOF marker, so the mock AI can tell which photo it was sent.
function jpegSize(b64){
  try { const b = Buffer.from(String(b64), "base64"); let i = 2;
    while (i < b.length) { if (b[i] !== 0xFF) return null; const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return {h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7)};
      i += 2 + len; } } catch {}
  return null;
}
function fakeAi(p, n, wide = 0){
  if (/Group the photos by physical item/.test(p)) {
    const N = Number(/These (\d+) photos/.exec(p)?.[1] || n), groups = [];
    for (let i = 1; i <= N; i += 2) groups.push({id: "new", label: `Thing ${groups.length + 1}`, photos: i + 1 <= N ? [i, i + 1] : [i]});
    return {groups};
  }
  // Like the real AI, the two pedals are only found if the group photo was actually sent.
  if (/List every separate item for sale visible/.test(p) && wide) return {items: [{label: "Boss DS-1 Distortion pedal", photo: wide, box: [200, 100, 850, 400]}, {label: "Blue chorus pedal", photo: wide, box: [200, 600, 850, 900]}]};
  if (/List every separate item for sale visible/.test(p) && S.ai.scene === "pedals") return {items: [{label: "Boss DS-1 Distortion pedal", photo: 1, box: [0, 0, 1000, 1000]}]};
  if (/List every separate item for sale visible/.test(p)) return {items: [{label: "The Matrix (DVD)", photo: 1, box: [100, 50, 900, 330]}, {label: "Inception (DVD)", photo: 1, box: [100, 360, 900, 640]}, {label: "Up (DVD)"}]};
  if (/Estimate shipping and pickup logistics/.test(p)) return {dims: "14x9x16", lb: 21, box: "18x13x20", carrier: "UPS Ground", ship_cost: 34, pack: "Double box", fragile: true, freight: false, vehicle: "Car", people: 1, pickup_note: "Handle on top"};
  if (/Read this product label/.test(p)) return {brand: "Fender", model: "PR 295", serial: "B123456", upc: "", specs: "120V 60Hz 15W", title: "Fender Blues Junior PR 295 Tube Amp"};
  if (/Split this US mailing address/.test(p)) return {name: "Pat Buyer", a1: "12 Elm St", a2: "", city: "Austin", st: "TX", zip: "78701"};
  const bundle = /BUNDLE/.test(p), local = /LOCAL PICKUP ONLY/.test(p), dead = /ITEM NOTES[^\n]*(doesn't power on|no power)/i.test(p);
  const box = /ORIGINAL BOX: INCLUDED/.test(p), bump = box ? 40 : 0, boxLine = box ? " Comes in the original box." : "";
  const only = (p.match(/ONLY for this one: "([^"]+)"/) || [])[1] || (/ONLY these together as a single lot/.test(p) ? "DVD lot" : ""), two = !only && /ITEM NOTES[^\n]*two pedals/i.test(p);
  const title = only ? only : bundle ? "Lot of office supplies" : dead ? "HP LaserJet Pro M404 Printer - For Parts, No Power" : "Fender Blues Junior Tube Guitar Amp";
  const site = local ? "facebook" : dead ? "ebay" : "reverb";
  const rank = local ? [{site: "facebook", price: 300, days: 3, why: "Fast local sale"}, {site: "craigslist", price: 290, days: 6, why: "Backup"}]
    : [{site, price: 380, days: 5, why: "Gear buyers pay more"}, {site: "ebay", price: 400, days: 7, why: "Wide reach"}, {site: "facebook", price: 300, days: 3, why: "Local cash"}, {site: "craigslist", price: 280, days: 8, why: "Backup"}];
  return {
    codes: {upc: dead ? "" : "885978123456", model: dead ? "M404n" : "PR 295", serial: "", qr: ""}, included: dead ? [] : ["power cord"], flaws: dead ? [] : ["scratch on top panel"],
    tiers: {quick: {price: 300, days: 3, sites: ["facebook"]}, fair: {price: 380, days: 10, sites: ["reverb", "ebay"]}, patient: {price: 440, days: 30, sites: ["reverb"]}},
    advice: {action: "wait", why: "Reverb buyers pay about $90 more for this amp.", gain: 90},
    items_in_photos: two ? [{label: "EHX Big Muff pedal", price: 70}, {label: "Expression pedal", price: 45}] : [],
    title, brand: dead ? "HP" : "Fender", model: dead ? "M404" : "Blues Junior", serial: "", replacement_value: dead ? 329 : 699, ebay_title: title + " Tested", description: `${title}. Used, works well.${boxLine}\n\nIncludes power cord.${local ? "\n\nPickup in Springfield." : ""}`,
    condition: dead ? "For parts / not working" : "Good", category: dead ? "Printers" : "Music gear", site, also: ["ebay"], why: "Music gear sells best there.",
    price: 380 + bump, low: 320, high: 450, fast: 330, questions: ["Does reverb work?"], search: "Fender Blues Junior", basis: "Recent sold comps $320 to $450.",
    shippable: !local, ranking: rank, other: dead ? [{key: "bestbuy", why: "Free recycling if it won't sell", price: 0, gain: "Gone today"}] : [{key: "sweetwater", why: "Trade-in is quick", price: 250, gain: "sells in days"}],
    low_value: "", logistics: {dims: "14x9x16", lb: 22, box: "18x13x20", carrier: "UPS Ground", ship_cost: 35, pack: "Double box", fragile: true, freight: false, vehicle: "Car", people: 1, pickup_note: ""},
    auction: dead || local ? {recommend: false} : {recommend: true, why: "Vintage tube amps draw bidders.", start: 199, reserve: 0, days: 7, end: "Sunday 7-9 PM Central", expect: 420},
    versions: Object.fromEntries(rank.map(r => [r.site, {title: `${title} (${r.site})`, price: r.price + bump, description: `${r.site} version. ${title}.${boxLine}`}])),
    _images: n
  };
}

function serveFile(req, res){
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/config.js") { res.writeHead(200, {"Content-Type": "text/javascript", "Cache-Control": "no-store"}); res.end(`window.LIQ_CONFIG = {mock: "/mock", noSw: ${/(^|;\s*)sw=1/.test(req.headers.cookie || "") ? "false" : "true"}, version: "test"};`); return; }
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, {"Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store"});
  fs.createReadStream(f).pipe(res);
}

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (!u.pathname.startsWith("/mock/")) return serveFile(req, res);
  let raw = "";
  req.on("data", c => { raw += c; if (raw.length > 60e6) req.destroy(); });
  req.on("end", async () => {
    const send = (st, o) => { res.writeHead(st, {"Content-Type": "application/json"}); res.end(JSON.stringify(o)); };
    let b = {}; try { b = raw ? JSON.parse(raw) : {}; } catch { return send(400, {message: "bad json"}); }
    const route = u.pathname.slice(5);
    // test controls
    if (route === "/_reset") { reset(); return send(200, {}); }
    if (route === "/_invite_only") { S.inviteOnly = !!b.on; return send(200, {}); }
    if (route === "/_state") return send(200, {lastRecover: S.lastRecover, users: Object.values(S.users).map(x => ({uid: x.uid, email: x.email})), hh: S.hh, members: S.members, docs: Object.values(S.docs), files: Object.keys(S.files), ai: S.ai});
    if (route === "/_ai") { S.ai.mode = b.mode || ""; if ("byoOnly" in b) { S.ai.byoOnly = !!b.byoOnly; S.ai.serverEmail = b.serverEmail || ""; } if (b.limit) S.aiLimit = b.limit; if ("delay" in b) S.ai.delay = b.delay; if ("scene" in b) S.ai.scene = b.scene; if ("failMatch" in b) { S.ai.failMatch = b.failMatch; S.ai.failCode = b.failCode; S.ai.failTimes = b.failTimes ?? 99; } return send(200, {}); }
    const fn = api[route]; if (!fn) return send(404, {message: "no route"});
    const uid = S.tokens[req.headers["x-mock-token"] || ""];
    if (!route.startsWith("/auth/") && !uid) return send(401, {message: "JWT expired", code: "session_expired"});
    if (route === "/ai" && S.ai.delay && !b.status) await new Promise(r => setTimeout(r, S.ai.delay));
    try { send(200, fn(b, uid) ?? {}); } catch (e) { send(e.status || 500, {message: e.message, code: e.code}); }
  });
}).listen(PORT, () => console.log(`test server on http://localhost:${PORT}`));
