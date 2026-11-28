// Offline-first sync.
// - Server ki entries phone par save (localStorage)
// - Har nayi entry/tabdeeli pehle phone ki "line" (queue, IndexedDB) mein, phir net ho to server par
// - Net wapas aaye, app khule, ya doosra banda kuch likhe (real-time) to sab khud sync
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { api, LS } from './lib';

const ROWS = 'khata.rows';
const QUEUE = 'khata.queue';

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
      : { ...base, category: 'payment', from: body.from, to: body.to };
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
    if (op.kind === 'create' && data.type !== 'expense' && data.to === me) Object.assign(data, { confirmedAt: new Date(op.at).toISOString(), confirmedBy: me }); // khud liye: tasdeeq nahi chahiye
    if (op.kind === 'create' && i < 0) out.push({ ...data, _id: op.key, clientId: op.key, createdBy: me, createdAt: new Date(op.at).toISOString() });
    else if (i >= 0) {
      const prev = out[i];
      const reset = prev.confirmedAt && (data.amount !== prev.amount || data.from !== prev.from) ? { confirmedAt: null, confirmedBy: null } : {};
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

  const pull = useCallback(async () => {
    if (!LS.get('khata.token')) return;
    const v0 = qVer.current;
    try {
      const r = await api('/entries');
      if (qVer.current !== v0) return; // beech mein kuch server ko gaya: purana jawab chhodo, flush naya layega
      setRows(r.rows);
      LS.set(ROWS, r.rows);
      setActivity(r.activity || []);
      LS.set('khata.activity', r.activity || []);
      if (r.khatas) { setKhatas(r.khatas); LS.set('khata.khatas', r.khatas); }
      if (r.requests) { setRequests(r.requests); LS.set('khata.requests', r.requests); }
      setOnline(true);
      const m = await api('/me/data').catch(() => null);
      if (m && qVer.current === v0) { setMine(m); LS.set('khata.mine', m); }
      return !!m;
    } catch (e) {
      if (e.status === 401) cb.current.onUnauthorized?.();
      else if (!e.status) setOnline(false);
      return false;
    }
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !LS.get('khata.token')) return;
    await ready.current;
    if (flushing.current) return;
    flushing.current = true;
    setSyncing(true);
    try {
      // Sirf isi login wale bande ka kaam bhejo (phone par doosra banda login ho to us ka kaam us ke naam na chala jaye)
      const own = () => qRef.current.find((o) => !o.by || o.by === cb.current.me);
      while (own()) {
        const op = own();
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
    await pull();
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
    const t = setInterval(() => (qRef.current.some((o) => !o.by || o.by === cb.current.me) ? flush() : pull()), 45000);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      document.removeEventListener('visibilitychange', vis);
      navigator.serviceWorker?.removeEventListener('message', msg);
      clearInterval(t);
    };
  }, [flush, pull]);

  // Real-time: server jab bhi kuch badle, foran naya data
  useEffect(() => {
    if (!token || typeof EventSource === 'undefined') return;
    let es, retry, dead = false;
    const open = async () => {
      let ticket;
      try { ticket = (await api('/stream/ticket', { method: 'POST' })).ticket; } catch { clearTimeout(retry); retry = setTimeout(open, 8000); return; }
      if (dead) return;
      es = new EventSource('/api/stream?s=' + encodeURIComponent(ticket));
      es.addEventListener('hello', () => { setLive(true); setOnline(true); flush(); });
      es.addEventListener('mine', () => pull());
      es.addEventListener('khatas', () => pull()); // nayi request / naya khata
      es.addEventListener('change', (ev) => {
        pull();
        try { const d = JSON.parse(ev.data || '{}'); if (d.by && d.by !== cb.current.me) cb.current.onRemote?.(d); } catch { /* */ }
      });
      es.onerror = () => {
        setLive(false);
        // Ticket purana ho gaya ya server so gaya: band karo aur naye ticket se dobara
        es.close(); clearTimeout(retry); retry = setTimeout(open, 4000);
      };
    };
    open();
    return () => { dead = true; clearTimeout(retry); es?.close(); };
  }, [token, pull, flush]);

  const myQueue = useMemo(() => queue.filter((o) => !o.by || o.by === me), [queue, me]);
  return { rows, activity, mine, khatas, requests, queue: myQueue, online, live, syncing, enqueue, pull, flush };
}
