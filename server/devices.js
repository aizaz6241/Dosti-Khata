// Jude hue devices (WhatsApp ki tarah): har login ek "device" (session) hai, zyada se zyada 5.
// Naya device QR se judta hai: purane phone par QR, naye phone ki pehli screen par "Device jodo" se scan.
import crypto from 'node:crypto';

export const MAX_DEVICES = 5;
const SAVE_EVERY = 5 * 60e3; // lastSeen har request par nahi, 5 minute mein ek dafa likho (DB par bojh kam)
const CACHE_MS = 60e3;
const LINK_SECONDS = 120;
const rid = (n) => crypto.randomBytes(n).toString('base64url');
const clip = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

// User agent se aasaan naam: "Android · Chrome", "iPhone · Safari (app)"
export function deviceName(ua = '', hint = {}) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /EdgA?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  const model = clip(hint.model, 40);
  return clip([model || os, br].filter(Boolean).join(' · '), 60);
}

const PRIVATE = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd|fe80)/i;

export function makeSessions({ store, prod, clientIp }) {
  const cache = new Map(); // sid -> { s, t }
  const places = new Map(); // ip -> place
  const put = (sid, s) => { cache.set(sid, { s, t: Date.now() }); if (cache.size > 100000) cache.delete(cache.keys().next().value); };

  // Shehar / mulk: pehle Cloudflare ke headers, warna ek dafa bahar se poocho (sirf production mein)
  const headerPlace = (req) => {
    const cc = clip(req.get('cf-ipcountry'), 2);
    return { city: clip(req.get('cf-ipcity'), 60), region: clip(req.get('cf-region'), 60), country: /^[A-Z]{2}$/.test(cc) && !['XX', 'T1'].includes(cc) ? cc : '' };
  };
  async function lookup(ip) {
    if (!prod || !ip || PRIVATE.test(ip)) return null;
    if (places.has(ip)) return places.get(ip);
    try {
      const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country_code`, { signal: AbortSignal.timeout(2500) });
      const j = await r.json();
      const p = j?.success ? { city: clip(j.city, 60), region: clip(j.region, 60), country: clip(j.country_code, 2) } : null;
      places.set(ip, p); if (places.size > 20000) places.delete(places.keys().next().value);
      return p;
    } catch { return null; }
  }
  const fill = (s, req) => {
    const hp = headerPlace(req);
    if (hp.city || hp.country) { s.place = hp; return; }
    lookup(s.ip).then((p) => { if (p && (p.city || p.country)) { s.place = p; store.sessions.update(s._id, { place: p }).catch(() => {}); } });
  };
  const view = (s) => ({ _id: s._id, user: s.user, via: s.via, name: s.name, app: !!s.app, ip: s.ip, place: s.place || {}, createdAt: s.createdAt, lastSeen: s.lastSeen, writes: s.writes || 0, events: (s.events || []).slice(-30) });

  async function get(sid) {
    if (!sid) return null;
    const c = cache.get(sid);
    if (c && Date.now() - c.t < CACHE_MS) return c.s;
    const s = await store.sessions.get(sid);
    put(sid, s || null);
    return s || null;
  }
  const list = async (uid) => (await store.sessions.all({ user: uid })).sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
  async function remove(sid) { await store.sessions.remove(sid).catch(() => {}); put(sid, null); }
  async function removeAll(uid, keep) { for (const s of await list(uid)) if (s._id !== keep) await remove(s._id); }

  // Naya device. Link se 5 poore hon to mana; Google/naya login par sab se purana (kam istemal wala) khud hat jata hai.
  async function create(u, req, via, { hint = {}, by = '' } = {}) {
    const all = await list(u._id);
    if (all.length >= MAX_DEVICES) {
      if (via === 'link') return { full: true };
      for (const old of all.slice(MAX_DEVICES - 1)) await remove(old._id);
    }
    const now = new Date().toISOString();
    const s = {
      _id: 's' + rid(12), user: u._id, via, name: deviceName(req.get('user-agent') || '', hint), app: !!hint.standalone,
      ip: clientIp(req), place: {}, createdAt: now, lastSeen: now, writes: 0, events: [{ at: now, w: via, d: clip(by, 60) }],
    };
    fill(s, req);
    await store.sessions.create(view(s));
    s._saved = Date.now();
    put(s._id, s);
    return s;
  }
  async function event(sid, w, d = '') {
    const s = await get(sid);
    if (!s) return;
    s.events = [...(s.events || []), { at: new Date().toISOString(), w, d: clip(d, 60) }].slice(-30);
    await store.sessions.update(sid, { events: s.events }).catch(() => {});
  }
  // Har request: "aakhri baar kab" aur kitni cheezein likhi. Thori thori der baad hi DB mein.
  function touch(s, req) {
    const now = Date.now();
    s.lastSeen = new Date(now).toISOString();
    if (req.method !== 'GET') s.writes = (s.writes || 0) + 1;
    const ip = clientIp(req);
    let dirty = false;
    if (ip && ip !== s.ip) { s.ip = ip; fill(s, req); dirty = true; }
    if (dirty || now - (s._saved || 0) > SAVE_EVERY) {
      s._saved = now;
      store.sessions.update(s._id, { lastSeen: s.lastSeen, writes: s.writes, ip: s.ip, place: s.place }).catch(() => {});
    }
  }

  // QR code: sirf 2 minute, ek hi dafa
  async function linkCode(u, sid) {
    const code = 'd.' + rid(18);
    await store.meta.create({ _id: 'lnk:' + code, value: { user: u._id, by: sid || '', exp: Date.now() + LINK_SECONDS * 1000 } });
    return { code, ttl: LINK_SECONDS };
  }
  async function useLink(code) {
    if (!/^d\.[A-Za-z0-9_-]{20,40}$/.test(String(code || ''))) return null;
    const m = await store.meta.get('lnk:' + code);
    if (!m) return null;
    await store.meta.remove('lnk:' + code).catch(() => {}); // ek hi dafa
    return m.value?.exp > Date.now() ? m.value : null;
  }

  return { get, list, remove, removeAll, create, event, touch, linkCode, useLink, view };
}
