// Offline-first sync.
// - Server ki entries phone par save (localStorage)
// - Har nayi entry/tabdeeli pehle phone ki "line" (queue, IndexedDB) mein, phir net ho to server par
// - Net wapas aaye, app khule, ya doosra banda kuch likhe (real-time) to sab khud sync
import { t_ } from './i18n.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { api, API, apiHeaders, needUpdate, LS } from './lib';

const ROWS = 'khata.rows';
const QUEUE = 'khata.queue';
const CUR = 'khata.cursor'; // pichli dafa server se kab liya (har bande ka alag): agli dafa sirf us ke baad ka

// "Sirf jo badla" mangwao. since na ho = poora data.
async function postSync(path, body) {
  const res = await fetch(API + path, {
    method: 'POST', cache: 'no-store',
    headers: apiHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 426) needUpdate();
  if (!res.ok) {
    const err = new Error(data.error || t_("Internet check karein, phir dobara koshish karein."));
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

import { mergeEntries, mergeMine, sameJson } from './syncMerge.js';
export { mergeEntries, mergeMine };

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const keyOf = (r) => r.clientId || String(r._id);
const round = (n) => Math.round(Number(n) * 100) / 100;

// Form ka data -> wahi shakal jo server save karta hai (taake offline bhi hisaab sahi bane)
export function normalize(body, ids) {
  const other = (p) => (p === ids[0] ? ids[1] : ids[0]);
  const base = { type: body.type, amount: round(body.amount), note: body.note || '', date: body.date, time: body.time };
  if (body.groupMode) { // group: hisse aur kis ko diye form khud bhejta hai
    return body.type === 'expense'
      ? { ...base, category: body.category, paidBy: body.paidBy, split: body.split, shares: body.shares || {} }
      : { ...base, type: body.type === 'loan' ? 'loan' : 'payment', category: body.type === 'loan' ? 'loan' : 'payment', from: body.from, to: body.to };
  }
  if (body.type !== 'expense') return { ...base, category: body.type, from: body.from, to: other(body.from) };
  const debtor = other(body.paidBy);
  const amt = base.amount;
  const owed = body.split === 'half' ? round(amt / 2) : body.split === 'full' ? amt : body.split === 'self' ? 0 : round(body.owed);
  return { ...base, category: body.category, paidBy: body.paidBy, split: body.split, shares: { [debtor]: owed, [body.paidBy]: round(amt - owed) } };
}

const isEntries = (op) => !op.col || op.col === 'entries';

// idsFor(khataId) -> us khate ke dono log
export function applyQueue(rows, queue, me, idsFor) {
  const out = rows.map((r) => ({ ...r }));
  const find = (key) => out.findIndex((r) => keyOf(r) === key || String(r._id) === key);
  for (const op of queue.filter(isEntries)) {
    const i = find(op.key);
    if (op.kind === 'delete') { if (i >= 0) out.splice(i, 1); continue; }
    if (op.kind === 'confirm') { if (i >= 0) out[i] = { ...out[i], confirmedAt: new Date(op.at).toISOString(), confirmedBy: me, pending: true }; continue; }
    const body = op.body || {};
    const shot = body.screenshot ? { fileUrl: body.screenshot } : body.removeScreenshot ? { fileUrl: null, fileId: null } : {};
    const khataId = (i >= 0 ? out[i].khataId : null) || body.khataId || 'k_legacy';
    const data = { ...normalize(body, idsFor(khataId)), ...shot, khataId, pending: true };
    const selfGot = data.type !== 'expense' && data.to === me; // paise mujhe mile aur main hi likh raha hoon: tasdeeq nahi chahiye (server jaisa)
    if (op.kind === 'create' && selfGot) Object.assign(data, { confirmedAt: new Date(op.at).toISOString(), confirmedBy: me });
    if (op.kind === 'create' && i < 0) out.push({ ...data, _id: op.key, clientId: op.key, createdBy: me, createdAt: new Date(op.at).toISOString() });
    else if (i >= 0) {
      const prev = out[i];
      const reset = selfGot ? (prev.confirmedAt && prev.confirmedBy === me ? {} : { confirmedAt: new Date(op.at).toISOString(), confirmedBy: me })
        : prev.confirmedAt && (data.amount !== prev.amount || data.from !== prev.from || data.to !== prev.to || data.type !== prev.type) ? { confirmedAt: null, confirmedBy: null } : {};
      out[i] = { ...prev, ...data, ...reset };
    }
  }
  return out;
}

// Mera Hisaab: phone ki line ko apne data par lagao (offline bhi sahi dikhe)
export const EMPTY_MINE = { accounts: [], ptx: [], contacts: [], links: [], prefs: { rates: {}, manual: [] } };
export function applyMine(mine, queue, me) {
  const out = { accounts: [...(mine?.accounts || [])], ptx: [...(mine?.ptx || [])], contacts: [...(mine?.contacts || [])], links: [...(mine?.links || [])], prefs: mine?.prefs || { rates: {}, manual: [] } };
  for (const op of queue) {
    if (isEntries(op)) continue;
    if (op.col === 'prefs') { out.prefs = { ...out.prefs, ...op.body, pending: true }; continue; }
    const list = out[op.col];
    if (!list) continue;
    const i = list.findIndex((r) => keyOf(r) === op.key || String(r._id) === op.key);
    if (op.kind === 'delete') {
      if (i < 0) continue;
      if (op.col === 'ptx' || op.col === 'links') list.splice(i, 1);
      else list[i] = { ...list[i], archived: true, pending: true }; // server faisla karega: mitao ya chhupao
      continue;
    }
    const data = { ...op.body, pending: true };
    if (op.kind === 'create' && i < 0) list.push({ ...data, _id: op.key, clientId: op.key, owner: me, createdAt: new Date(op.at).toISOString() });
    else if (i >= 0) list[i] = { ...list[i], ...data };
  }
  return out;
}

// Line mein naya kaam jodo, purane kaam ke saath mila kar (sirf usi bande ke kaam se)
function mergeOp(queue, op) {
  const others = queue.filter((o) => o.by && op.by && o.by !== op.by);
  return [...others, ...mergeOwn(queue.filter((o) => !others.includes(o)), op)];
}
function mergeOwn(queue, op) {
  const q = [...queue];
  const idx = (kind) => q.findIndex((o) => o.key === op.key && o.kind === kind);
  if (op.col === 'prefs') return [...q.filter((o) => o.col !== 'prefs'), op];
  if (op.kind === 'create' || op.kind === 'confirm') return [...q, op];
  const c = idx('create');
  if (op.kind === 'update') {
    if (c >= 0) { q[c] = { ...q[c], body: mergeBody(q[c].body, op.body), rev: (q[c].rev || 0) + 1 }; return q; }
    const u = idx('update');
    if (u >= 0) { q[u] = { ...q[u], body: mergeBody(q[u].body, op.body), at: op.at, rev: (q[u].rev || 0) + 1 }; return q; }
    return [...q, op];
  }
  // delete: baqi kaam hata do. Delete phir bhi bhejo, kyun ke ho sakta hai pehli koshish
  // server tak pohanch gayi ho (jawab kho gaya ho). Na pohanchi ho to server "nahi mili" kahega, koi baat nahi.
  return [...q.filter((o) => o.key !== op.key), op];
}
function mergeBody(a, b) {
  const m = { ...a, ...b };
  if (!b.screenshot && a.screenshot && !b.removeScreenshot) m.screenshot = a.screenshot;
  if (b.removeScreenshot) { delete m.screenshot; }
  if (b.screenshot) delete m.removeScreenshot;
  return m;
}

export function useKhata({ token, me, onError, onUnauthorized, onRemote }) {
  const [rows, setRows] = useState(() => LS.get(ROWS, null));
  const [activity, setActivity] = useState(() => LS.get('khata.activity', []));
  const [khatas, setKhatas] = useState(() => LS.get('khata.khatas', null)); // mere sab khate (dost)
  const [requests, setRequests] = useState(() => LS.get('khata.requests', { incoming: [], outgoing: [] }));
  const [mine, setMine] = useState(() => LS.get('khata.mine', EMPTY_MINE));
  const meRef = useRef(me);
  useEffect(() => { // log out / doosra banda: pichle bande ka hisaab memory mein bhi na rahe
    if (meRef.current === me) return;
    meRef.current = me;
    setRows(LS.get(ROWS, null)); setActivity(LS.get('khata.activity', [])); setMine(LS.get('khata.mine', EMPTY_MINE));
    setKhatas(LS.get('khata.khatas', null)); setRequests(LS.get('khata.requests', { incoming: [], outgoing: [] }));
  }, [me]);
  const [queue, setQueue] = useState([]);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [live, setLive] = useState(false);
  const liveRef = useRef(false);
  useEffect(() => { liveRef.current = live; }, [live]);
  const [syncing, setSyncing] = useState(false);
  const qRef = useRef([]);
  const flushing = useRef(false);
  const inflight = useRef(null); // abhi server ko ja raha kaam
  // Phone mein rakhi line pehle load ho, phir koi naya kaam jude
  const ready = useRef(null);
  if (!ready.current) {
    ready.current = (async () => {
      let q = [];
      try { q = (await idbGet(QUEUE)) || []; } catch { q = LS.get(QUEUE, []); }
      q = q.map((o) => (o.id ? o : { ...o, id: newId() }));
      qRef.current = q;
      setQueue(q);
    })();
  }

  const cb = useRef({ onError, onUnauthorized, onRemote, me });
  cb.current = { onError, onUnauthorized, onRemote, me };

  const qVer = useRef(0); // line chhoti hone ka number (kuch server tak pohancha)
  const saveQueue = useCallback(async (q) => {
    if (q.length < qRef.current.length) qVer.current++; // kuch server tak pohanch gaya
    qRef.current = q;
    setQueue(q);
    try { await idbSet(QUEUE, q); } catch { LS.set(QUEUE, q); }
  }, []);

  // what: 'all' | 'entries' (dosti khate) | 'mine' (Mera Hisaab). Sirf woh mangwao jo badla.
  const pullNow = useCallback(async (what = 'all') => {
    if (!LS.get('khata.token')) return false;
    const v0 = qVer.current;
    const saved = LS.get(CUR, {}) || {};
    const cur = saved.me === cb.current.me ? saved : {}; // doosre bande ka waqt kabhi na bhejo
    const setCur = (k, v) => { const c = LS.get(CUR, {}) || {}; LS.set(CUR, { ...(c.me === cb.current.me ? c : {}), me: cb.current.me, [k]: v }); };
    try {
      if (what !== 'mine') {
        const prevRows = LS.get(ROWS, null);
        const prevK = LS.get('khata.khatas', null);
        const body = prevRows && prevK && cur.e ? { since: cur.e, known: prevK.map((k) => k.id), kv: cur.kv } : {};
        const d = await postSync('/sync', body);
        if (qVer.current !== v0) return false; // beech mein kuch server ko gaya: purana jawab chhodo, flush naya layega
        const m = mergeEntries({ rows: prevRows || [], activity: LS.get('khata.activity', []) || [] }, d);
        if (m.changed || !prevRows) { setRows(m.rows); LS.set(ROWS, m.rows); setActivity(m.activity); LS.set('khata.activity', m.activity); }
        if (d.khatas && !sameJson(d.khatas, prevK)) { setKhatas(d.khatas); LS.set('khata.khatas', d.khatas); }
        if (d.requests && !sameJson(d.requests, LS.get('khata.requests', null))) { setRequests(d.requests); LS.set('khata.requests', d.requests); }
        setCur('e', d.cursor);
        if (d.kv && d.khatas) setCur('kv', d.kv); // khatas aaye to unka nishan; na aaye to purana hi sahi
        setOnline(true);
      }
      if (what !== 'entries') {
        const prev = LS.get('khata.mine', null);
        const d = await postSync('/me/sync', prev && cur.m ? { since: cur.m } : {}).catch(() => null);
        if (!d) return what === 'mine' ? false : true;
        if (qVer.current === v0) {
          const m = mergeMine(prev || EMPTY_MINE, d);
          if (m.changed || !prev) { setMine(m.mine); LS.set('khata.mine', m.mine); }
          setCur('m', d.cursor);
        }
        setOnline(true);
      }
      return true;
    } catch (e) {
      if (e.status === 401) cb.current.onUnauthorized?.();
      else if (!e.status) setOnline(false);
      return false;
    }
  }, []);
  // Ek waqt mein ek hi pull; beech mein aur maang aaye to khatam hote hi ek aur (10 events = 1-2 requests)
  const pullJob = useRef({ running: null, want: null });
  const pull = useCallback((what = 'all') => {
    const j = pullJob.current;
    const merge = (a, b) => (!a ? b : a === b ? a : 'all');
    if (j.running) { j.want = merge(j.want, what); return j.running; }
    const run = async (w) => {
      let ok = await pullNow(w);
      while (j.want) { const next = j.want; j.want = null; ok = await pullNow(next); }
      return ok;
    };
    j.running = run(what).finally(() => { j.running = null; });
    return j.running;
  }, [pullNow]);
  // Real-time events thore se ruk kar (kai events ek saath aayen to ek hi request)
  const soonT = useRef({ t: null, what: null });
  const pullSoon = useCallback((what) => {
    const s = soonT.current;
    s.what = !s.what ? what : s.what === what ? what : 'all';
    clearTimeout(s.t);
    s.t = setTimeout(() => { const w = s.what; s.what = null; pull(w); }, 350);
  }, [pull]);

  const flush = useCallback(async () => {
    if (flushing.current || !LS.get('khata.token')) return;
    await ready.current;
    if (flushing.current) return;
    flushing.current = true;
    const sent = new Set(); // kis kis cheez ka kaam server ko gaya
    setSyncing(true);
    try {
      // Sirf isi login wale bande ka kaam bhejo (phone par doosra banda login ho to us ka kaam us ke naam na chala jaye)
      const own = () => qRef.current.find((o) => !o.by || o.by === cb.current.me);
      while (own()) {
        const op = own();
        sent.add(op.col && op.col !== 'entries' ? 'mine' : 'entries');
        inflight.current = op;
        try {
          if (op.col && op.col !== 'entries') {
            const base = '/me/' + op.col;
            if (op.col === 'prefs' || op.kind === 'create') await api(base, { method: 'POST', body: { ...op.body, clientId: op.col === 'prefs' ? undefined : op.key } });
            else if (op.kind === 'update') await api(base + '/' + encodeURIComponent(op.key), { method: 'PUT', body: op.body });
            else await api(base + '/' + encodeURIComponent(op.key), { method: 'DELETE' });
          } else if (op.kind === 'create') await api('/entries', { method: 'POST', body: { ...op.body, clientId: op.key } });
          else if (op.kind === 'update') await api('/entries/' + encodeURIComponent(op.key), { method: 'PUT', body: op.body });
          else if (op.kind === 'confirm') await api('/entries/' + encodeURIComponent(op.key) + '/confirm', { method: 'POST' });
          else await api('/entries/' + encodeURIComponent(op.key), { method: 'DELETE' });
        } catch (e) {
          if (!e.status || e.status >= 500 || e.status === 429) { setOnline(!!e.status); break; } // net nahi / server so raha: baad mein
          if (e.status === 401) { cb.current.onUnauthorized?.(); break; }
          if (!(op.kind === 'delete' && e.status === 404)) cb.current.onError?.(e.message);
        }
        // Kaam ho gaya (ya server ne mana kar diya): line se hatao.
        // Agar bhejte waqt user ne isi entry ko badal diya tha, to woh tabdeeli agli baar "update" ban kar jaye.
        const now = qRef.current.find((o) => o.id === op.id);
        let next = qRef.current.filter((o) => o.id !== op.id);
        if (now && (now.rev || 0) !== (op.rev || 0) && now.kind !== 'delete') {
          next = [{ ...now, kind: 'update', rev: 0 }, ...next];
        }
        await saveQueue(next);
      }
    } finally {
      inflight.current = null;
      flushing.current = false;
      setSyncing(false);
    }
    // Sirf entries gayi thin to sirf entries mangwao (Mera Hisaab nahi), aur ulta bhi
    await pull(sent.size === 1 ? [...sent][0] : 'all');
  }, [pull, saveQueue]);

  const enqueue = useCallback(async (op) => {
    await ready.current;
    const full = { ...op, id: newId(), rev: 0, at: Date.now(), by: cb.current.me };
    let next = mergeOp(qRef.current, full);
    // Jo entry abhi server ko ja rahi hai, us ka delete line mein zaroor rahe
    const fly = inflight.current;
    if (op.kind === 'delete' && fly && fly.key === op.key) {
      next = [...next.filter((o) => o.key !== op.key), full];
    }
    await saveQueue(next);
    flush();
  }, [flush, saveQueue]);

  useEffect(() => { if (token) ready.current.then(flush); }, [token, flush]);

  // Net aaye/jaye
  useEffect(() => {
    const on = () => { setOnline(true); flush(); };
    const off = () => setOnline(false);
    const vis = () => document.visibilityState === 'visible' && flush();
    const msg = (e) => { if (e.data?.type === 'refresh') { pull(); if (e.data.chime) cb.current.onRemote?.({ push: true }); } };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    document.addEventListener('visibilitychange', vis);
    navigator.serviceWorker?.addEventListener('message', msg);
    // Live (SSE) chal raha ho to server khud batata hai; tab sirf har 3 minute ek halki check (bachao ke liye). Live na ho to 45 second.
    let last = Date.now();
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return; // app background mein: kuch nahi
      if (qRef.current.some((o) => !o.by || o.by === cb.current.me)) { flush(); return; }
      if (!liveRef.current || Date.now() - last > 3 * 60e3) { last = Date.now(); pull(); }
    }, 45000);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      document.removeEventListener('visibilitychange', vis);
      navigator.serviceWorker?.removeEventListener('message', msg);
      clearInterval(t);
    };
  }, [flush, pull]);

  // Real-time: server jab bhi kuch badle, foran naya data.
  // Server har 20 second "ping" bhejta hai. 50 second tak kuch na aaye to connection mara hua (mobile net
  // badla, phone so kar utha): band kar ke naya jodo. Naya judte hi "hello" par poora sync (beech ka chhoota sab aa jata hai).
  useEffect(() => {
    if (!token || typeof EventSource === 'undefined') return;
    let es = null, retry, dead = false, beat = Date.now(), opening = false;
    const alive = () => { beat = Date.now(); };
    const close = () => { if (es) { es.close(); es = null; } setLive(false); };
    const open = async () => {
      if (dead || opening) return;
      opening = true;
      close(); clearTimeout(retry);
      let ticket;
      try { ticket = (await api('/stream/ticket', { method: 'POST' })).ticket; } catch { opening = false; retry = setTimeout(open, 8000); return; }
      opening = false;
      if (dead) return;
      alive();
      const s = new EventSource(API + '/stream?s=' + encodeURIComponent(ticket));
      es = s;
      s.addEventListener('hello', () => { alive(); setLive(true); setOnline(true); flush(); });
      s.addEventListener('ping', alive);
      s.addEventListener('mine', () => { alive(); pullSoon('mine'); });
      s.addEventListener('khatas', () => { alive(); pullSoon('entries'); }); // nayi request / naya khata
      s.addEventListener('change', (ev) => {
        alive(); pullSoon('entries');
        try { const d = JSON.parse(ev.data || '{}'); if (d.by && d.by !== cb.current.me) cb.current.onRemote?.(d); } catch { /* */ }
      });
      // Account (masalan Business payout ka option mila) / devices badle: app ke woh hisse khud taaza ho jayen
      s.addEventListener('account', () => { alive(); window.dispatchEvent(new Event('khata:account')); });
      s.addEventListener('devices', () => { alive(); window.dispatchEvent(new Event('khata:devices')); });
      s.onerror = () => {
        if (es !== s) return;
        close();
        if (document.visibilityState === 'hidden') return; // chhupi app: wapas aane par khulega
        retry = setTimeout(open, 4000); // ticket purana / server so gaya: naye ticket se dobara
      };
    };
    open();
    // Pehra: connection zinda hai? (sirf jab app saamne ho)
    const watch = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!es || Date.now() - beat > 50e3) open();
    }, 15e3);
    // App 60 second se zyada chhupi rahe to live connection band (server/bandwidth bache); wapas aane par naya
    let hideT;
    const vis = () => {
      clearTimeout(hideT);
      if (document.visibilityState === 'hidden') hideT = setTimeout(close, 60e3);
      else if (!es || es.readyState === 2 || Date.now() - beat > 30e3) open(); // band, ya bohat der se chup: naya
    };
    const online = () => open(); // net wapas: purana connection aksar mara hua hota hai
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);
    return () => { dead = true; clearTimeout(retry); clearTimeout(hideT); clearInterval(watch); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', online); es?.close(); };
  }, [token, pullSoon, flush]);

  const myQueue = useMemo(() => queue.filter((o) => !o.by || o.by === me), [queue, me]);
  return { rows, activity, mine, khatas, requests, queue: myQueue, online, live, syncing, enqueue, pull, flush };
}
