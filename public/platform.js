/* LiquiDate platform layer.
   The app was first written against Claude's artifact capabilities (claude.use("db"), "sample", "assets"...).
   This file provides the same small interfaces on top of Supabase (logins, sync, photo backup) and the
   AI proxy, plus a sign-in / household gate. The app itself (app.js) loads only after the gate passes. */
(() => {
"use strict";
const CFG = window.LIQ_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const LS = {
  get(k, d = null){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k){ try { localStorage.removeItem(k); } catch {} }
};
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isOffline = e => !navigator.onLine || e?.offline || /failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out/i.test(String(e?.message || e || ""));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function errOf(e, fallback){ const m = String(e?.message || e?.error_description || e?.msg || e || ""); return m && m !== "[object Object]" ? m : fallback; }

/* ======================= backends ======================= */
function supabaseBackend(url, key){
  const sb = window.supabase.createClient(url, key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "liq-auth"}});
  const must = ({data, error}) => { if (error) throw error; return data; };
  const here = () => location.origin + location.pathname;
  return {
    kind: "supabase", sb,
    async session(){ const {data} = await sb.auth.getSession(); const s = data?.session; return s ? {uid: s.user.id, email: s.user.email} : null; },
    onAuth(cb){ sb.auth.onAuthStateChange((ev, s) => cb(ev, s ? {uid: s.user.id, email: s.user.email} : null)); },
    async signIn(email, password){ must(await sb.auth.signInWithPassword({email, password})); },
    async signUp(email, password, invite){ const d = must(await sb.auth.signUp({email, password, options: {emailRedirectTo: here(), data: invite ? {invite} : {}}})); return {needsConfirm: !d.session}; },
    async resetPassword(email){ must(await sb.auth.resetPasswordForEmail(email, {redirectTo: here()})); },
    async setPassword(password){ must(await sb.auth.updateUser({password})); },
    async signOut(){ await sb.auth.signOut().catch(() => {}); },
    async token(){ const {data} = await sb.auth.getSession(); return data?.session?.access_token || ""; },
    async memberships(uid){
      const rows = must(await sb.from("members").select("household_id,name,role,status,created_at,households(id,name,join_code,owner_id)").eq("user_id", uid));
      return rows.map(r => ({id: r.household_id, myName: r.name, role: r.role, status: r.status, name: r.households?.name || "Household", code: r.households?.join_code || "", owner: r.households?.owner_id}));
    },
    async createHousehold(name, myName){ const h = must(await sb.rpc("create_household", {p_name: name, p_my_name: myName})); return h.id; },
    async joinHousehold(code, myName){ return must(await sb.rpc("join_household", {p_code: code, p_name: myName})); },
    async listMembers(hh){ return must(await sb.from("members").select("user_id,name,role,status,created_at").eq("household_id", hh).order("created_at")).map(m => ({uid: m.user_id, name: m.name, role: m.role, status: m.status, joined: Date.parse(m.created_at)})); },
    async setMemberStatus(hh, uid, status){ must(await sb.from("members").update({status}).eq("household_id", hh).eq("user_id", uid)); },
    async removeMember(hh, uid){ must(await sb.from("members").delete().eq("household_id", hh).eq("user_id", uid)); },
    async renameMe(hh, uid, name){ must(await sb.from("members").update({name}).eq("household_id", hh).eq("user_id", uid)); },
    async renameHousehold(hh, name){ must(await sb.from("households").update({name}).eq("id", hh)); },
    async rotateCode(hh){ return must(await sb.rpc("rotate_join_code", {p_household: hh})); },
    async setAiKey(provider, k, model){ return must(await sb.rpc("set_my_ai_key", {p_provider: provider, p_key: k, p_model: model || ""})); },
    async clearAiKey(){ must(await sb.rpc("clear_my_ai_key")); },
    async myAiKey(){ return must(await sb.rpc("my_ai_key")); },
    async createInvite(){ return must(await sb.rpc("create_app_invite")); },
    // Photos first (the database can't delete stored files), then everything else and the login.
    async deleteAccount(ctx){
      const mine = await this.memberships(ctx.uid), st = sb.storage.from("photos");
      const files = async prefix => { const out = []; for (let off = 0; ; off += 1000) { const L = must(await st.list(prefix, {limit: 1000, offset: off})); out.push(...L); if (L.length < 1000) break; } return out; };
      for (const m of mine) {
        const folders = m.owner === ctx.uid ? (await files(m.id)).filter(f => !f.id).map(f => `${m.id}/${f.name}`) : [`${m.id}/${ctx.uid}`];
        for (const f of folders) { const names = (await files(f)).filter(x => x.id).map(x => `${f}/${x.name}`); for (let i = 0; i < names.length; i += 100) must(await st.remove(names.slice(i, i + 100))); }
      }
      must(await sb.rpc("delete_my_account"));
      await sb.auth.signOut().catch(() => {});
    },
    async docsList(hh, path){
      const out = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const rows = must(await sb.from("docs").select("id,data").eq("household_id", hh).eq("path", path).range(from, from + N - 1));
        out.push(...rows); if (rows.length < N) break;
      }
      return out;
    },
    async docsUpsert(hh, path, id, data){ must(await sb.from("docs").upsert({household_id: hh, path, id, data}, {onConflict: "household_id,path,id"})); },
    async docsDelete(hh, path, id){ must(await sb.from("docs").delete().eq("household_id", hh).eq("path", path).eq("id", id)); },
    subscribe(hh, onChange){
      const ch = sb.channel("hh-" + hh + "-" + rid())  // unique name: supabase-js reuses a channel with the same name and then refuses new listeners
        .on("postgres_changes", {event: "*", schema: "public", table: "docs", filter: `household_id=eq.${hh}`}, () => onChange("docs"))
        .on("postgres_changes", {event: "*", schema: "public", table: "members", filter: `household_id=eq.${hh}`}, () => onChange("members"))
        .subscribe();
      return () => sb.removeChannel(ch);
    },
    async upload(path, blob){ must(await sb.storage.from("photos").upload(path, blob, {contentType: blob.type || "image/jpeg", upsert: true})); },
    async download(path){ return must(await sb.storage.from("photos").download(path)); },
    async signedUrl(path, secs){ return must(await sb.storage.from("photos").createSignedUrl(path, secs)).signedUrl; },
    async remove(path){ must(await sb.storage.from("photos").remove([path])); },
    async ai(body){
      let r;
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), body.status ? 15000 : 150000);
      try { r = await fetch(url.replace(/\/$/, "") + "/functions/v1/ai", {method: "POST", signal: ac.signal, headers: {"Content-Type": "application/json", apikey: key, Authorization: "Bearer " + await this.token()}, body: JSON.stringify(body)}); }
      catch (e) { clearTimeout(t); throw ac.signal.aborted ? {code: "timeout", message: "The AI took too long to answer."} : {code: isOffline(e) ? "offline" : "upstream_error", message: errOf(e)}; }
      clearTimeout(t);
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.error) throw {code: j?.error?.code || (r.status === 429 ? "rate_limited" : r.status === 401 ? "session_expired" : r.status === 404 ? "ai_not_configured" : "upstream_error"), message: j?.error?.message || "AI error " + r.status};
      return j;
    }
  };
}

/* Test backend: talks to tests/server.mjs, which enforces the same rules as the SQL policies. */
function mockBackend(base){
  const tokKey = "mock-session";
  let authCb = () => {};
  const call = async (path, body) => {
    let r;
    try { r = await fetch(base + path, {method: "POST", headers: {"Content-Type": "application/json", "x-mock-token": LS.get(tokKey)?.token || ""}, body: JSON.stringify(body || {})}); }
    catch (e) { throw Object.assign(new Error("Failed to fetch"), {offline: true}); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.message || "error " + r.status), {status: r.status, code: j.code});
    return j;
  };
  return {
    kind: "mock",
    async session(){
      const t = (location.hash.match(/mock_token=([^&]+)/) || [])[1];
      if (t) { try { LS.set(tokKey, await call("/auth/redeem", {t})); } catch {} history.replaceState(null, "", location.pathname + "#type=recovery"); }
      const s = LS.get(tokKey); return s ? {uid: s.uid, email: s.email} : null; },
    onAuth(cb){ authCb = cb; },
    async signIn(email, password){ const s = await call("/auth/signin", {email, password}); LS.set(tokKey, s); authCb("SIGNED_IN", s); },
    async signUp(email, password, invite){ const s = await call("/auth/signup", {email, password, invite}); LS.set(tokKey, s); authCb("SIGNED_IN", s); return {needsConfirm: false}; },
    async resetPassword(email){ await call("/auth/recover", {email}); },
    async setPassword(password){ await call("/auth/password", {password}); },
    async signOut(){ LS.del(tokKey); authCb("SIGNED_OUT", null); },
    async token(){ return LS.get(tokKey)?.token || ""; },
    memberships: () => call("/hh/mine"),
    async createHousehold(name, myName){ return (await call("/hh/create", {name, myName})).id; },
    joinHousehold: (code, myName) => call("/hh/join", {code, myName}),
    listMembers: hh => call("/hh/members", {hh}),
    setMemberStatus: (hh, uid, status) => call("/hh/status", {hh, uid, status}),
    removeMember: (hh, uid) => call("/hh/remove", {hh, uid}),
    renameMe: (hh, uid, name) => call("/hh/rename-me", {hh, name}),
    renameHousehold: (hh, name) => call("/hh/rename", {hh, name}),
    async rotateCode(hh){ return (await call("/hh/rotate", {hh})).code; },
    setAiKey: (provider, k, model) => call("/ai/key/set", {provider, key: k, model}),
    clearAiKey: () => call("/ai/key/clear"),
    async myAiKey(){ return (await call("/ai/key/mine")).key; },
    async createInvite(){ return (await call("/app/invite")).code; },
    async deleteAccount(){ await call("/account/delete"); LS.del(tokKey); },
    docsList: (hh, path) => call("/docs/list", {hh, path}),
    docsUpsert: (hh, path, id, data) => call("/docs/upsert", {hh, path, id, data}),
    docsDelete: (hh, path, id) => call("/docs/delete", {hh, path, id}),
    subscribe(hh, onChange){
      let v = -1, stop = false;
      (async () => { while (!stop) { try { const r = await call("/version", {hh}); if (v >= 0 && r.v !== v) { onChange("docs"); onChange("members"); } v = r.v; } catch {} await sleep(600); } })();
      return () => { stop = true; };
    },
    async upload(path, blob){ const b64 = await blobB64(blob); await call("/storage/upload", {path, type: blob.type || "image/jpeg", b64}); },
    async download(path){ const r = await call("/storage/download", {path}); return await (await fetch(`data:${r.type};base64,${r.b64}`)).blob(); },
    remove: path => call("/storage/remove", {path}),
    async signedUrl(path, secs){ return (await call("/storage/sign", {path, secs})).url; },
    async ai(body){ try { return await call("/ai", body); } catch (e) { throw {code: e.offline ? "offline" : e.code || "upstream_error", message: e.message}; } }
  };
}

function blobB64(blob){ return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); }); }
async function toJpegB64(blob, max = 1024){
  try {
    const bmp = await (window.createImageBitmap ? createImageBitmap(blob) : new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = rej; im.src = u; }));
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82));
    return {type: "image/jpeg", data: await blobB64(out)};
  } catch { return {type: blob.type && /jpeg|png|webp/.test(blob.type) ? blob.type : "image/jpeg", data: await blobB64(blob)}; }
}

/* ======================= sync engine (db shim) ======================= */
function makeDb(B, ctx){
  const {hh, uid} = ctx;
  const OUT = "liq-outbox:" + hh, cacheK = p => `liq-cache:${hh}:${p}`;
  let outbox = LS.get(OUT, {});
  const server = new Map(), listeners = new Map(), memberL = new Set();
  const persist = () => { if (!LS.set(OUT, outbox)) window.dispatchEvent(new CustomEvent("liq-sync-error", {detail: {quota: true}})); status(); };
  const base = path => { const v = server.has(path) ? server.get(path) : LS.get(cacheK(path), null); return Array.isArray(v) ? v : null; };
  function view(path){
    const m = new Map((base(path) || []).map(d => [d.id, d.data]));
    for (const e of Object.values(outbox)) if (e.path === path) { if (e.op === "del") m.delete(e.id); else m.set(e.id, e.data); }
    return [...m].map(([id, data]) => ({id, data}));
  }
  const mkDoc = (id, data) => ({id, exists: data != null, data: () => clone(data)});
  const snap = (path, fromCache) => { const docs = view(path).map(d => mkDoc(d.id, d.data)); return {docs, size: docs.length, empty: !docs.length, metadata: {fromCache}}; };
  function emit(path, fromCache){ for (const l of listeners.get(path) || []) { try { l(snap(path, fromCache)); } catch (e) { console.error(e); } } }
  const fresh = new Set();
  async function refresh(path){
    try { const docs = await B.docsList(hh, path); if (!Array.isArray(docs)) throw new Error("bad list"); server.set(path, docs); LS.set(cacheK(path), docs); fresh.add(path); emit(path, false); }
    catch (e) { if (!isOffline(e)) console.warn("refresh failed", path, e); }
  }
  let flushing = false;
  async function flush(){
    if (flushing) return; flushing = true;
    try {
      for (const [k, e] of Object.entries(outbox)) {
        try {
          if (e.op === "del") await B.docsDelete(hh, e.path, e.id); else await B.docsUpsert(hh, e.path, e.id, e.data);
          const arr = (base(e.path) || []).filter(d => d.id !== e.id); if (e.op !== "del") arr.push({id: e.id, data: e.data});
          server.set(e.path, arr); LS.set(cacheK(e.path), arr);
          if (outbox[k] === e || outbox[k]?.t === e.t) delete outbox[k];
        } catch (err) {
          if (isOffline(err)) break;
          console.warn("sync rejected", e.path, e.id, err);
          if (outbox[k]?.t === e.t) delete outbox[k];
          window.dispatchEvent(new CustomEvent("liq-sync-error", {detail: {message: errOf(err), quota: /23514|check constraint|too large|quota/i.test(errOf(err) + (err.code || ""))}}));
          emit(e.path, false);
        }
      }
    } finally { flushing = false; persist(); }
  }
  function queue(path, id, op, data){
    const e = {path, id, op, data: op === "del" ? null : clone(data), t: Date.now() + Math.random()};
    outbox[path + "\u0001" + id] = e; persist(); emit(path, !fresh.has(path)); flush();
  }
  function status(){
    const n = Object.keys(outbox).length;
    window.dispatchEvent(new CustomEvent("liq-sync", {detail: {pending: n, online: navigator.onLine}}));
  }
  // live updates + safety nets
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(() => { for (const p of listeners.keys()) refresh(p); }, 350); };
  B.subscribe(hh, kind => { if (kind === "docs") soon(); else for (const f of memberL) f(); });
  setInterval(() => { if (!document.hidden) { if (Object.keys(outbox).length) flush(); } }, 15000);
  setInterval(() => { if (!document.hidden) for (const p of listeners.keys()) refresh(p); }, 60000);
  window.addEventListener("online", () => { flush(); soon(); status(); });
  window.addEventListener("offline", status);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { flush(); soon(); } });
  flush();

  // members are rows in their own table, shown to the app as a collection
  const membersColl = {
    onSnapshot(cb){
      const run = async () => {
        try { const ms = await B.listMembers(hh); const docs = ms.filter(m => m.role === "member" && m.status === "approved").map(m => mkDoc(m.uid, {name: m.name, joined: m.joined})); cb({docs, size: docs.length, empty: !docs.length, metadata: {fromCache: false}}); }
        catch (e) { if (!isOffline(e)) console.warn(e); }
      };
      memberL.add(run); run(); return () => memberL.delete(run);
    },
    async get(){ const ms = await B.listMembers(hh); const docs = ms.filter(m => m.role === "member" && m.status === "approved").map(m => mkDoc(m.uid, {name: m.name, joined: m.joined})); return {docs, size: docs.length, empty: !docs.length, metadata: {fromCache: false}}; },
    doc(id){ return memberDoc(id); }
  };
  function memberDoc(id){
    return {
      async get(){ if (id !== uid) return mkDoc(id, null); return mkDoc(id, {name: ctx.myName, joined: ctx.joined || Date.now()}); },
      async set(d){ if (id !== uid) throw new Error("Not allowed"); const name = String(d?.name || "Family member").slice(0, 40); await B.renameMe(hh, uid, name); ctx.myName = name; },
      async delete(){ }
    };
  }
  function coll(path){
    if (path === "members") return membersColl;
    return {
      onSnapshot(cb, err){
        let set = listeners.get(path); if (!set) listeners.set(path, set = new Set());
        set.add(cb);
        if (base(path)) queueMicrotask(() => { try { cb(snap(path, true)); } catch (e) { console.error(e); } });
        refresh(path);
        return () => set.delete(cb);
      },
      async get(){ await refresh(path); return snap(path, !fresh.has(path)); },
      doc(id){ return docRef(path, String(id)); }
    };
  }
  function docRef(path, id){
    if (path === "members") return memberDoc(id);
    return {
      async get(){ if (!fresh.has(path)) await refresh(path); const d = view(path).find(x => x.id === id); return mkDoc(id, d ? d.data : null); },
      async set(data){ queue(path, id, "set", data); },
      async delete(){ queue(path, id, "del"); }
    };
  }
  return {
    collection: coll,
    doc(p){ const s = String(p).split("/"); const id = s.pop(); return docRef(s.join("/"), id); },
    _flush: flush, _pending: () => Object.keys(outbox).length
  };
}

/* ======================= capabilities ======================= */
function makeCaps(B, ctx){
  const db = B && ctx.hh ? makeDb(B, ctx) : null;
  const user = B && ctx.uid ? {id: async () => ctx.uid, isOwner: async () => ctx.role === "owner", email: ctx.email} : null;
  const assets = B && ctx.hh ? {
    async upload(blob){ const id = `${ctx.hh}/${ctx.uid}/${rid()}.jpg`; try { await B.upload(id, blob); } catch (e) { throw Object.assign(new Error(errOf(e, "upload failed")), {code: /exceed|too large|quota|413/i.test(errOf(e)) ? "quota_exceeded" : isOffline(e) ? "offline" : "upload_failed"}); } return {id}; },
    async delete(id){ if (String(id).startsWith(ctx.hh + "/")) await B.remove(id); },
    async fetch(id){ return await B.download(id); },
    // A temporary public link to one backed-up photo, for a site that fetches photos itself (Reverb).
    async link(id, secs = 3 * 86400){ return await B.signedUrl(id, secs); }
  } : null;
  const sample = B && ctx.hh ? {
    async limits(){ return {images: {maxCount: 5}}; },
    async json(prompt, opts = {}){
      if (!navigator.onLine) throw {code: "offline"};
      const images = [];
      for (const b of (opts.images || []).slice(0, 5)) if (b) images.push(await toJpegB64(b));
      const r = await B.ai({prompt, images});
      return r.json;
    }
  } : null;
  const downloads = {
    async save({filename, data}){
      const blob = data instanceof Blob ? data : new Blob([data]);
      if (IOS && navigator.canShare) {
        try { const f = new File([blob], filename, {type: blob.type || "application/octet-stream"}); if (navigator.canShare({files: [f]})) { await navigator.share({files: [f]}); return; } }
        catch (e) { if (e?.name === "AbortError") return; }
      }
      const u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = filename; a.rel = "noopener"; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    }
  };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const dictation = SR ? (() => {
    let rec = null, fin = () => {}, part = () => {}, st = () => {};
    return {
      onFinal(f){ fin = f; }, onPartial(f){ part = f; }, onState(f){ st = f; },
      async start(){
        rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true; rec.continuous = false;
        rec.onstart = () => st({state: "listening"});
        rec.onresult = e => { let f = "", p = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; (r.isFinal ? (f += r[0].transcript) : (p += r[0].transcript)); } if (p) part({text: p}); if (f) fin({text: f}); };
        rec.onerror = e => st({state: "idle", reason: e.error === "not-allowed" || e.error === "service-not-allowed" ? "not_granted" : e.error});
        rec.onend = () => st({state: "idle"});
        try { rec.start(); } catch (e) { st({state: "idle", reason: "not_granted"}); throw {code: "not_granted"}; }
      },
      async stop(){ try { rec?.stop(); } catch {} }
    };
  })() : null;
  const caps = {db, user, assets, sample, downloads, dictation, mcp: null};
  return {use: async name => caps[name] ?? null, _caps: caps};
}

/* ======================= gate (sign in + household) ======================= */
const B = CFG.mock ? mockBackend(CFG.mock) : CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase ? supabaseBackend(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
const ctx = {uid: null, email: "", hh: null, role: null, myName: "", hhName: "", code: "", list: []};
const joinParam = (new URLSearchParams(location.search).get("join") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
if (joinParam) LS.set("liq-join", joinParam);
const inviteParam = (new URLSearchParams(location.search).get("invite") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
if (inviteParam) LS.set("liq-invite", inviteParam);

function gate(html){ const g = $("gate"); g.hidden = false; $("gateBody").innerHTML = html; const f = g.querySelector("input"); if (f && !matchMedia("(pointer:coarse)").matches) f.focus(); }
function gateMsg(m, bad = true){ const n = $("gateMsg"); if (n) { n.textContent = m; n.className = "gmsg" + (bad ? " bad" : ""); n.hidden = !m; } }
async function busyBtn(btn, label, fn){ const t = btn.textContent; btn.disabled = true; btn.textContent = label; try { await fn(); } catch (e) { gateMsg(friendly(e)); } finally { btn.disabled = false; btn.textContent = t; } }
function friendly(e){
  const m = errOf(e, "Something went wrong.");
  if (isOffline(e)) return navigator.onLine && CFG.supabaseUrl
    ? "Can't reach the LiquiDate server, but your internet works. The server is probably asleep: the free Supabase plan pauses it after a week without use. The owner signs in at supabase.com and taps Restore project. Then try again in a couple of minutes."
    : "You're offline. Connect to the internet and try again.";
  if (/invalid login|invalid credentials/i.test(m)) return "That email and password don't match. Try again or reset your password.";
  if (/already registered|already exists/i.test(m)) return "That email already has an account. Sign in instead.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you, then sign in.";
  if (/password.*(at least|short|6)/i.test(m)) return "Use a password with at least 8 characters.";
  if (/rate limit|too many/i.test(m)) return "Too many tries. Wait a minute and try again.";
  if (/database error saving new user|invite-only/i.test(m)) return "LiquiDate is invite-only. Ask the person who shared it with you for an invite link, then open that link.";
  if (/storage limit/i.test(m)) return "This household has reached its storage limit. Delete old items or ask the owner.";
  return m.slice(0, 200);
}

function showSignIn(mode = "in"){
  const up = mode === "up";
  const invited = up && !!LS.get("liq-invite");
  gate(`<h2>${invited ? "You're invited to LiquiDate" : up ? "Create your account" : "Sign in"}</h2><p class="sub">${invited ? "Your invite code is filled in. Pick an email and password and you're in." : up ? "One account per person. Family members make their own." : "Snap it, list it, sell it."}</p>
    <form id="gForm" novalidate>
      <label class="f" for="gEmail">Email</label><input type="email" id="gEmail" autocomplete="email" inputmode="email" required>
      <label class="f" for="gPw">Password</label><input type="password" id="gPw" autocomplete="${up ? "new-password" : "current-password"}" minlength="8" required>
      ${up ? `<label class="f" for="gInv">Invite code</label><input type="text" id="gInv" autocomplete="off" autocapitalize="characters" maxlength="12" value="${esc(LS.get("liq-invite") || LS.get("liq-join") || "")}" placeholder="From your invite link">` : ""}
      <p class="gmsg" id="gateMsg" hidden></p>
      <button class="go" id="gGo" type="submit" style="margin-top:14px">${up ? "Create account" : "Sign in"}</button>
      ${up ? `<p class="note" style="text-align:center">By creating an account you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Use and Privacy note</a>.</p>` : ""}
    </form>
    <div class="chips" style="margin-top:12px;justify-content:center">${up ? `<button class="small" id="gIn">I have an account</button>` : `<button class="small" id="gUp">Create an account</button><button class="small" id="gForgot">Forgot password</button>`}</div>
    ${inviteParam && !up ? `<p class="note" style="text-align:center">You have an invite. Tap Create an account.</p>` : ""}
    ${joinParam || LS.get("liq-join") ? `<p class="note" style="text-align:center">You were invited to a household. Sign in or create an account to ask to join.</p>` : ""}
    ${IOS && !(navigator.standalone || matchMedia("(display-mode: standalone)").matches) ? (invited ? `<p class="note" id="gA2hs" style="text-align:center">On iPhone: create your account here first, so your invite counts. Then tap Share, Add to Home Screen, and sign in from the new icon.</p>` : `<p class="note" id="gA2hs" style="text-align:center">On iPhone, add LiquiDate to your Home Screen first: tap Share, then Add to Home Screen, and sign in from the new icon. iPhone keeps that app separate from Safari, so signing in here means signing in twice.</p>`) : ""}
    <p class="note" style="text-align:center;margin-top:18px"><button class="small" id="gLocal" style="min-height:40px">Use on this phone only, no account</button></p>`);
  $("gForm").onsubmit = e => { e.preventDefault();
    const email = $("gEmail").value.trim(), pw = $("gPw").value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { gateMsg("Enter your email address."); return; }
    if (pw.length < (up ? 8 : 1)) { gateMsg(up ? "Use a password with at least 8 characters." : "Enter your password."); return; }
    busyBtn($("gGo"), up ? "Creating…" : "Signing in…", async () => {
      if (up) { const r = await B.signUp(email, pw, ($("gInv")?.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "")); LS.del("liq-invite"); if (r.needsConfirm) { gate(`<h2>Check your email</h2><p>We sent a confirmation link to <b>${esc(email)}</b>. Open it on this phone, then come back and sign in.</p><button class="go" id="gBack">Back to sign in</button>`); $("gBack").onclick = () => showSignIn(); return; } }
      else await B.signIn(email, pw);
      await afterAuth();
    });
  };
  $("gUp") && ($("gUp").onclick = () => showSignIn("up"));
  $("gIn") && ($("gIn").onclick = () => showSignIn("in"));
  $("gForgot") && ($("gForgot").onclick = () => {
    const email = $("gEmail").value.trim();
    if (!email) { gateMsg("Type your email above, then tap Forgot password."); return; }
    busyBtn($("gForgot"), "Sending…", async () => { await B.resetPassword(email); gateMsg("If that email has an account, a reset link is on its way.", false); });
  });
  $("gLocal").onclick = () => { LS.set("liq-mode", "local"); startApp(null); };
}

function showNewPassword(){
  gate(`<h2>Set a new password</h2><form id="gForm"><label class="f" for="gPw">New password</label><input type="password" id="gPw" autocomplete="new-password" minlength="8"><p class="gmsg" id="gateMsg" hidden></p><button class="go" id="gGo" type="submit" style="margin-top:14px">Save password</button></form>`);
  $("gForm").onsubmit = e => { e.preventDefault(); const pw = $("gPw").value; if (pw.length < 8) { gateMsg("At least 8 characters."); return; }
    busyBtn($("gGo"), "Saving…", async () => { await B.setPassword(pw); history.replaceState(null, "", location.pathname); await afterAuth(); }); };
}

function showHousehold(list){
  const pend = list.filter(m => m.status === "pending"), denied = list.filter(m => m.status === "denied");
  const code = LS.get("liq-join") || "";
  gate(`<h2>Your household</h2><p class="sub">Signed in as ${esc(ctx.email)}.</p>
    ${pend.map(m => `<div class="card" style="margin-bottom:10px"><b>Asked to join ${esc(m.name)}. Waiting for the owner to approve you.</b><p class="why">The owner sees your request in their Setup tab. This screen moves on by itself once they approve.</p></div>`).join("")}
    ${denied.map(m => `<div class="card" style="margin-bottom:10px"><b>The owner of ${esc(m.name)} didn't approve this account.</b><p class="why">Ask them, then enter the code again to re-request.</p></div>`).join("")}
    <div class="card" style="margin-bottom:10px"><h3>Join a household</h3><p class="why">Got a code or QR from the owner? Enter it here.</p>
      <label class="f" for="gCode">Household code</label><input type="text" id="gCode" autocapitalize="characters" autocomplete="off" maxlength="12" value="${esc(code)}" placeholder="e.g. K7PQ2MXA">
      <label class="f" for="gName">Your name</label><input type="text" id="gName" maxlength="20" placeholder="So the owner knows it's you" value="${esc(LS.get("liq-myname-j", ""))}">
      <button class="go" id="gJoin" style="margin-top:12px">Ask to join</button></div>
    <div class="card"><h3>Start my own household</h3><p class="why">You're the owner. You approve who joins and approve their items before they're posted.</p>
      <label class="f" for="gHh">Household name</label><input type="text" id="gHh" maxlength="40" placeholder="e.g. Rivera house">
      <label class="f" for="gMe">Your name</label><input type="text" id="gMe" maxlength="20" placeholder="e.g. Sam">
      <button class="yel" id="gNew" style="margin-top:12px;width:100%">Start household</button></div>
    <p class="gmsg" id="gateMsg" hidden></p>
    <div class="chips" style="margin-top:14px;justify-content:center"><button class="small" id="gOut">Sign out</button></div>`);
  $("gJoin").onclick = () => { const c = $("gCode").value.trim(), n = $("gName").value.trim();
    if (c.replace(/[^A-Za-z0-9]/g, "").length < 6) { gateMsg("Enter the 8-character code from the owner."); return; }
    if (!n) { gateMsg("Add your name so the owner knows who's asking."); return; }
    LS.set("liq-myname-j", n);
    busyBtn($("gJoin"), "Sending…", async () => { const r = await B.joinHousehold(c, n); LS.del("liq-join"); await afterAuth(r.household_id); }); };
  $("gNew").onclick = () => { const n = $("gMe").value.trim(); if (!n) { gateMsg("Add your name."); return; }
    busyBtn($("gNew"), "Starting…", async () => { const id = await B.createHousehold($("gHh").value.trim() || `${n}'s household`, n); LS.set("liq-hh", id); await afterAuth(id); }); };
  $("gOut").onclick = signOut;
  if (pend.length) setTimeout(() => { if (!started && !$("gate").hidden && $("gJoin") && !document.activeElement?.matches?.("input")) afterAuth(); }, 8000);
}

async function afterAuth(prefer){
  const s = await B.session();
  if (!s) { showSignIn(); return; }
  ctx.uid = s.uid; ctx.email = s.email || "";
  let list;
  try { list = await B.memberships(s.uid); LS.set("liq-ms:" + s.uid, list); }
  catch (e) { list = LS.get("liq-ms:" + s.uid, null); if (!list) { gate(`<h2>Can't reach the server</h2><p class="sub">${esc(friendly(e))}</p><button class="go" id="gRetry">Try again</button>`); $("gRetry").onclick = () => afterAuth(prefer); return; } }
  ctx.list = list;
  const ok = list.filter(m => m.status === "approved");
  const want = prefer || LS.get("liq-hh");
  const pick = ok.find(m => m.id === want) || ok.find(m => m.role === "owner") || ok[0];
  const pendingJoin = LS.get("liq-join");
  if (LS.get("liq-force-hh")) { LS.del("liq-force-hh"); showHousehold(list); return; }
  if (!pick || (pendingJoin && !list.some(m => m.code === pendingJoin))) { showHousehold(list); return; }
  LS.set("liq-hh", pick.id);
  Object.assign(ctx, {hh: pick.id, role: pick.role, myName: pick.myName, hhName: pick.name, code: pick.code, owner: pick.owner});
  startApp(B);
}

let started = false;
function scopeLocalData(key){
  // Different person or household on this phone: clear the previous one's local copy first.
  const prev = LS.get("liq-scope");
  if (prev && prev !== key) {
    for (const k of Object.keys(localStorage)) if (/^liq-(items|people|me|setup|extras|area|home|myname|ref|outbox|cache|sheet)/.test(k)) LS.del(k);
    try { indexedDB.deleteDatabase("liquidate"); } catch {}
  }
  LS.set("liq-scope", key);
}
function startApp(backend){
  if (started) { location.reload(); return; }
  started = true;
  scopeLocalData(backend ? `${ctx.uid}:${ctx.hh}` : "local");
  window.claude = makeCaps(backend, ctx);
  window.LiqPlatform = api(backend);
  $("gate").hidden = true; document.body.classList.add("ready");
  const s = document.createElement("script"); s.src = "app.js?v=" + (CFG.version || "1"); document.body.append(s);
}

async function signOut(){
  const n = window.claude?._caps?.db?._pending?.() || 0;
  if (n && !confirm(`${n} change${n === 1 ? " hasn't" : "s haven't"} synced yet and will be lost. Sign out anyway?`)) return;
  await B?.signOut();
  LS.del("liq-mode"); LS.del("liq-hh");
  location.replace(location.pathname);
}

function api(backend){
  return {
    mode: backend ? "account" : "local", ctx, IOS,
    inviteLink: () => ctx.code ? `${location.origin}${location.pathname}?join=${ctx.code}` : "",
    listMembers: () => backend.listMembers(ctx.hh),
    setStatus: (uid, st) => backend.setMemberStatus(ctx.hh, uid, st),
    removeMember: uid => backend.removeMember(ctx.hh, uid),
    async rotateCode(){ ctx.code = await backend.rotateCode(ctx.hh); return ctx.code; },
    async appInviteLink(){ const c = await backend.createInvite(); return `${location.origin}${location.pathname}?invite=${c}`; },
    async deleteAccount(){ await backend.deleteAccount(ctx); ["liq-mode", "liq-hh", "liq-join", "liq-invite"].forEach(k => LS.del(k)); location.replace(location.pathname); },
    aiKey: {
      get: () => backend.myAiKey(),
      set: (provider, k, model) => backend.setAiKey(provider, k, model),
      clear: () => backend.clearAiKey(),
      status: () => backend.ai({status: true})
    },
    async renameHousehold(n){ await backend.renameHousehold(ctx.hh, n); ctx.hhName = n; },
    onMembers(f){ if (backend && ctx.hh) backend.subscribe(ctx.hh, k => { if (k === "members") f(); }); },
    async leave(){ if (!confirm("Leave this household? Your items in it stay with the owner.")) return; await backend.removeMember(ctx.hh, ctx.uid); LS.del("liq-hh"); location.replace(location.pathname); },
    switchTo(id){ LS.set("liq-hh", id); location.replace(location.pathname); },
    newHousehold(){ LS.set("liq-force-hh", true); location.replace(location.pathname); },
    signOut,
    signIn(){ LS.del("liq-mode"); location.replace(location.pathname); }
  };
}

/* ======================= boot ======================= */
async function boot(){
  if (!B) {
    if (LS.get("liq-mode") === "local") { startApp(null); return; }
    gate(`<h2>LiquiDate</h2><p class="sub">This copy isn't connected to a server yet, so there are no accounts or AI writing. You can still use it on this phone.</p><button class="go" id="gLocal">Use on this phone only</button><p class="note">Setting it up? Fill in config.js with your Supabase project URL and anon key.</p>`);
    $("gLocal").onclick = () => { LS.set("liq-mode", "local"); startApp(null); };
    return;
  }
  B.onAuth((ev) => { if (ev === "PASSWORD_RECOVERY") showNewPassword(); if (ev === "SIGNED_OUT" && started) location.replace(location.pathname); });
  if (/type=recovery/.test(location.hash)) { await sleep(300); if (await B.session()) { showNewPassword(); return; } }
  if (LS.get("liq-mode") === "local" && !joinParam) { startApp(null); return; }
  const s = await B.session().catch(() => null);
  if (!s) { showSignIn(LS.get("liq-join") || LS.get("liq-invite") ? "up" : "in"); return; }
  await afterAuth();
}

/* PWA: offline cache, keep storage, install prompt.
   Updates: the phone checks for a new version when the app opens, every time it comes back to the
   front, and hourly while open. A new version shows the "New version ready" banner (app.js). */
if ("serviceWorker" in navigator && location.protocol === "https:" || location.hostname === "localhost" && "serviceWorker" in navigator && !CFG.noSw) {
  const ready = () => { window.liqUpdateReady = true; window.dispatchEvent(new CustomEvent("liq-update")); };
  navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) ready();
    reg.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => { if ((w.state === "installed" || w.state === "activated") && navigator.serviceWorker.controller && !window.liqUpdateReady) ready(); }); });
    let last = Date.now();
    const check = () => { if (Date.now() - last < 60_000 || !navigator.onLine) return; last = Date.now(); reg.update().catch(() => {}); };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    window.addEventListener("focus", check); window.addEventListener("online", check);
    setInterval(() => { last = 0; check(); }, 3_600_000);
  }).catch(() => {});
}
try { navigator.storage?.persist?.(); } catch {}
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.liqInstall = e; window.dispatchEvent(new CustomEvent("liq-installable")); });

boot().catch(e => { console.error(e); gate(`<h2>Something went wrong</h2><p class="sub">${esc(friendly(e))}</p><button class="go" id="gReload">Reload</button>`); document.getElementById("gReload")?.addEventListener("click", () => location.reload()); });
})();
