import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createStore, SYNC_MAX_AGE } from './store.js';
import { other } from './ledger.js';
import { summaryFromRows, applyChange, BAL_V } from './balance.js';
import { setupPush } from './push.js';
import { snapshot, diff, shareOf } from './activity.js';
import { createAI } from './ai.js';
import { personalRoutes } from './personal.js';
import { createRates } from './rates.js';
import { hookRoutes, hookAdminRoutes } from './hook.js';
import { createGoogle } from './google.js';
import { makeSessions, MAX_DEVICES } from './devices.js';
import { UTApi, UTFile } from 'uploadthing/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const PROD = !!process.env.MONGODB_URI;
// Live server par secret zaroori: is ke bina koi bhi QR / link / group code jaali bana sakta tha
const SECRET = process.env.APP_SECRET || (PROD ? '' : 'dosti-khata-dev-secret');
if (!SECRET) { console.error('APP_SECRET set nahi! Render par APP_SECRET (32+ huroof) lagao.'); process.exit(1); }
if (PROD && SECRET.length < 32) console.error('KHATRA: APP_SECRET bohat chhota hai (32+ huroof rakho).');

// Do purane accounts. PIN sirf pehli dafa set hota hai, baad mein app se badla ja sakta hai.
// Pehle default PIN code mein likhe the (GitHub par public). Live server par woh ab nahi chalte.
const LEAKED_PINS = ['6241', '2120'];
const PEOPLE = [
  { id: 'aizaz', name: process.env.PERSON_A || 'Aizaz', pin: process.env.PIN_AIZAZ || (PROD ? '' : '6241') },
  { id: 'abdullah', name: process.env.PERSON_B || 'Abdullah', pin: process.env.PIN_ABDULLAH || (PROD ? '' : '2120') },
];
const pinLocked = new Set(); // live par jin ka PIN abhi bhi public wala hai: PIN se login band (Google se khulta hai)
const IDS = PEOPLE.map((p) => p.id);
// Business payout (Bazario jaisa software se khud aamdani): purane do accounts + jin ko Aizaz ijazat de
const OWNER = IDS[0];
let payoutAllow = new Set();
const canPayout = (id) => isMember(id) || payoutAllow.has(id);
const nameOf = (id) => PEOPLE.find((p) => p.id === id)?.name || users.get(id)?.name || 'Dost';
let push = null; // setupPush ke baad
const ai = createAI();
const publicPeople = () => PEOPLE.map(({ id, name }) => ({ id, name }));

const store = createStore();
const utapi = process.env.UPLOADTHING_TOKEN ? new UTApi({ token: process.env.UPLOADTHING_TOKEN }) : null;
const app = express();
app.set('trust proxy', 1);
// Asli bande ka IP (Render ke aage Cloudflare hai; is ke bina sab ek hi IP lag sakte the aur had sab par lagti)
const clientIp = (req) => {
  const ip = (PROD && req.get('cf-connecting-ip')) || req.ip || '';
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; // IPv6: poora /64 ek ginti
};
app.disable('x-powered-by');

// API ka version: app /api/v1/... bulati hai. Kal API badle to /api/v2 bana kar purani app bhi chalti rahe.
// (Purana /api/... bhi abhi chalta hai, purani app aur Bazario ke liye.)
app.use((req, _res, next) => { if (req.url.startsWith('/api/v1/')) req.url = '/api/' + req.url.slice(8); next(); });
// Bohat purani app (MIN_APP_BUILD se kam): "update karo" (426). App khud naya version le leti hai.
const MIN_APP_BUILD = Number(process.env.MIN_APP_BUILD || 0);
app.use('/api', (req, res, next) => {
  const b = Number(req.get('x-app-build'));
  if (MIN_APP_BUILD && Number.isFinite(b) && b > 0 && b < MIN_APP_BUILD) return res.status(426).json({ error: 'App purani ho gayi hai. Update ho rahi hai...', update: true });
  next();
});

// Hifazati headers: page kisi aur site mein chhup kar na khule, sirf apni files chalein, waghera
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), geolocation=(), payment=(), usb=(), microphone=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', // Google login ka popup
    'Content-Security-Policy': [
      "default-src 'self'", "script-src 'self' https://accounts.google.com/gsi/client", "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style", "font-src 'self' data:",
      "img-src 'self' data: blob: https://utfs.io https://*.ufs.sh https://*.googleusercontent.com", "connect-src 'self' https://accounts.google.com/gsi/", "worker-src 'self' blob:",
      "frame-src https://accounts.google.com/gsi/",
      "manifest-src 'self'", "media-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
    ].join('; '),
  });
  if (PROD) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
// Har IP ki had: ek minute mein 600 se zyada API calls nahi (koi hamla kare to server na baithe)
const hits = new Map();
setInterval(() => hits.clear(), 60e3).unref();
app.use('/api', (req, res, next) => {
  const ip = clientIp(req);
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
  if (n > 600) return res.status(429).json({ error: 'Bohat zyada requests. Ek minute baad.' });
  next();
});
// Bari body sirf entries (screenshot) ke liye; baqi sab chhoti
app.use('/api/hook', express.json({ limit: '16kb' })); // payout parchi chhoti hi hoti hai
// 8MB tak ki body sirf login wale ki parho (pehle bina login bhi poori parhi jati thi: server ko thakane ka raasta)
const authedEarly = (req, res, next) => (userFromToken(req.get('x-khata-token')) ? next() : res.status(401).json({ error: 'Dobara login karein.' }));
app.use('/api/entries', authedEarly, express.json({ limit: '8mb' }));
app.use('/api/ai', authedEarly, express.json({ limit: '4mb' }));
app.use(express.json({ limit: '200kb' }));
app.use((req, _res, next) => { if (req.body == null || typeof req.body !== 'object') req.body = {}; next(); });
if (process.env.DEBUG_REQ) app.use('/api/entries', (req, _res, next) => { console.log(new Date().toISOString().slice(11, 23), req.method, req.url, req.body?.amount ?? ''); next(); });

/* ---------------- accounts ---------------- */
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
// Users memory mein, saath mein username aur Google se seedha dhoondne ki fehrist
// (pehle har login / request par saare users ek ek kar ke dekhe jate the)
class UserMap extends Map {
  constructor() { super(); this.byName = new Map(); this.bySub = new Map(); }
  #drop(id) {
    const o = super.get(id);
    if (!o) return;
    if (o.username && this.byName.get(o.username) === id) this.byName.delete(o.username);
    if (o.googleSub && this.bySub.get(o.googleSub) === id) this.bySub.delete(o.googleSub);
  }
  set(id, u) {
    this.#drop(id);
    super.set(id, u);
    if (u?.username) this.byName.set(u.username, id);
    if (u?.googleSub) this.bySub.set(u.googleSub, id);
    return this;
  }
  delete(id) { this.#drop(id); return super.delete(id); }
}
const users = new UserMap();

async function loadUsers() {
  for (const p of PEOPLE) {
    let u = await store.users.get(p.id);
    const envPin = /^\d{4,8}$/.test(p.pin || '') && !(PROD && LEAKED_PINS.includes(p.pin)) ? p.pin : null;
    if (!u) {
      const salt = crypto.randomBytes(16).toString('hex');
      // PIN na diya ho to koi bhi andaza na laga sake (sirf Google ya baad mein env PIN)
      u = await store.users.create({ _id: p.id, name: p.name, pinSalt: salt, pinHash: hashPin(envPin || crypto.randomBytes(16).toString('hex'), salt) });
    } else if (PROD && u.pinHash && LEAKED_PINS.some((x) => pinOk(u, x))) {
      if (envPin) { // naya PIN env se: purane sab login (tokens) bhi band
        const salt = crypto.randomBytes(16).toString('hex');
        u = await store.users.update(p.id, { pinSalt: salt, pinHash: hashPin(envPin, salt) });
        console.log(`${p.id}: public PIN hata kar env wala PIN laga diya`);
      } else { pinLocked.add(p.id); console.error(`KHATRA: ${p.id} ka PIN abhi bhi public wala hai. PIN login band. App se PIN badlo ya PIN_${p.id.toUpperCase()} env lagao.`); }
    }
    if (!u.username) u = (await store.users.update(p.id, { username: p.id })) || u; // purane accounts ka username = id
    await store.registers.claim('u:' + u.username, u._id); // pehle se ho to koi baat nahi
    users.set(p.id, u);
  }
  // Baqi sab (Google / bina login wale) accounts
  for (const u of await store.users.all()) if (!users.has(u._id)) users.set(u._id, u);
}

/* ---- naye accounts: Google ya bina login (guest) ---- */
const google = createGoogle({ prod: PROD });
const fullIp = (req) => (PROD && req.get('cf-connecting-ip')) || req.ip || '';
const sessions = makeSessions({ store, prod: PROD, clientIp: fullIp });
// Login hote hi naya device (session) aur us ka token
const devHint = (req) => { const d = req.body?.device || {}; return { model: typeof d.model === 'string' ? d.model : '', standalone: !!d.standalone }; };
async function loginReply(u, req, via, extra = {}) {
  const s = await sessions.create(u, req, via, { hint: devHint(req), ...extra });
  if (s.full) return null;
  return { token: tokenFor(u, s._id), me: u._id, people: publicPeople(), profile: profileOf(u) };
}
const isMember = (id) => IDS.includes(id); // Aizaz-Abdullah wala dosti khata (abhi sirf in dono ka)
const RESERVED = new Set(['admin', 'root', 'support', 'help', 'dosti', 'khata', 'dostikhata', 'ezox', 'api', 'system', 'official', 'bazario']);
const normUser = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();
const userOk = (s) => /^[a-z][a-z0-9_.]{2,19}$/.test(s) && !/[_.]{2}/.test(s) && !/[_.]$/.test(s) && !RESERVED.has(s);
const userTaken = (s, exceptId) => { const id = users.byName.get(s); return !!id && id !== exceptId; };
const byGoogle = (sub) => users.get(users.bySub.get(sub)) || null;
const byUsername = (s) => users.get(users.byName.get(s)) || null;
function freshUsername(name) {
  let base = String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 14);
  if (!/^[a-z]/.test(base) || base.length < 3) base = 'user';
  if (base !== 'user' && userOk(base) && !userTaken(base)) return base;
  for (let i = 0; i < 50; i++) {
    const s = base + crypto.randomInt(1000, 10000);
    if (userOk(s) && !userTaken(s)) return s;
  }
  return 'user' + crypto.randomBytes(5).toString('hex');
}
// Registers: username / Google / do logon ka khata ek hi ka ho. Pehle register mein jagah lo, phir likho.
// (Kal database tukron mein bata to unique index kaam nahi karega; yeh fehrist karegi.)
const REG = { user: (s) => 'u:' + s, google: (s) => 'g:' + s, pair: (s) => 'p:' + s };
async function claimUsername(name, id) {
  for (let i = 0; i < 6; i++) {
    const s = i === 0 ? name : freshUsername(name);
    if (await store.registers.claim(REG.user(s), id)) return s;
  }
  const s = 'user' + crypto.randomBytes(5).toString('hex');
  if (await store.registers.claim(REG.user(s), id)) return s;
  throw new Error('Username nahi mila, dobara koshish karo.');
}
async function newUser(fields) {
  const id = 'u_' + crypto.randomBytes(9).toString('hex');
  if (fields.googleSub && !(await store.registers.claim(REG.google(fields.googleSub), id))) {
    // Isi waqt doosri request ne yehi Google account bana diya: wohi lo
    const ref = await store.registers.get(REG.google(fields.googleSub));
    const ex = users.get(ref) || (ref && await store.users.get(ref));
    if (ex) { users.set(ex._id, ex); return ex; }
    throw Object.assign(new Error('Thori der baad dobara koshish karo.'), { status: 409 });
  }
  let username;
  try {
    username = await claimUsername(freshUsername(fields.guest ? '' : fields.name), id);
    const u = await store.users.create({ _id: id, tokenKey: crypto.randomBytes(24).toString('hex'), username, ...fields });
    users.set(u._id, u);
    return u;
  } catch (e) { // aadha kaam wapas
    if (username) await store.registers.release(REG.user(username), id).catch(() => {});
    if (fields.googleSub) await store.registers.release(REG.google(fields.googleSub), id).catch(() => {});
    throw e;
  }
}
async function dropUser(u) {
  await store.users.remove(u._id); users.delete(u._id);
  if (u.username) await store.registers.release(REG.user(u.username), u._id);
  if (u.googleSub) await store.registers.release(REG.google(u.googleSub), u._id);
}
const profileOf = (u) => ({
  id: u._id,
  name: PEOPLE.find((p) => p.id === u._id)?.name || u.name || 'Mehmaan',
  username: u.username || null,
  email: u.email || null,
  google: !!u.googleSub,
  guest: !u.googleSub && !u.pinHash,
  legacy: !!u.pinHash,
  member: isMember(u._id),
  payout: canPayout(u._id),
  owner: u._id === OWNER,
});
// Naya account jis mein kuch likha hi nahi (na account, na len-den, na log, na koi khata/group, na koi entry)
// (Pehle sirf Mera Hisaab dekha jata tha: jis ke sirf dosti khate the woh "khaali" samjha ja kar mit jata tha.)
async function emptyAccount(u) {
  if (u.pinHash || isMember(u._id)) return false;
  if (myKhatas(u._id).length) return false;
  const [a, t, c, e, inv] = await Promise.all([
    store.accounts.find({ owner: u._id }), store.ptx.find({ owner: u._id }), store.contacts.find({ owner: u._id }),
    store.entries.find({ createdBy: u._id }), store.invites.find({ from: u._id, status: 'pending' }),
  ]);
  return !a && !t && !c && !e && !inv;
}
// Asli tareekh (2026-02-31 jaisi ghalat nahi), warna mahine ka hisaab bigar jata
const nextDay = () => new Date(Date.now() + 29 * 3600e3).toISOString().slice(0, 10); // Pakistan ka kal (aage ki tareekh ki had)
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && (() => { const t = Date.parse(s + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s; })();
const cleanName = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 40);

/* ---- khate: har do dost ka ek khata. Purana Aizaz-Abdullah wala = k_legacy ---- */
const LEGACY_K = 'k_legacy';
// Khate memory mein, saath mein "kis bande ke khate" aur "is jodi ka khata" ki fehrist
// (pehle har request par saare khate ek ek kar ke dekhe jate the: log barhne par server dheema)
class KhataMap extends Map {
  constructor() { super(); this.byUser = new Map(); this.byPair = new Map(); }
  #drop(id) {
    const o = super.get(id);
    if (!o) return;
    for (const m of o.members || []) this.byUser.get(m)?.delete(id);
    if (o.pair && this.byPair.get(o.pair) === id) this.byPair.delete(o.pair);
  }
  set(id, k) {
    this.#drop(id);
    super.set(id, k);
    for (const m of k.members || []) { if (!this.byUser.has(m)) this.byUser.set(m, new Set()); this.byUser.get(m).add(id); }
    if (k.pair) this.byPair.set(k.pair, id);
    return this;
  }
  delete(id) { this.#drop(id); return super.delete(id); }
  of(me) { return [...(this.byUser.get(me) || [])].map((id) => super.get(id)).filter(Boolean); }
  pairOf(a, b) { const k = super.get(this.byPair.get(pairKey(a, b))); return k && k.type !== 'group' ? k : null; }
}
const khatas = new KhataMap();
const kOf = (row) => row?.khataId || LEGACY_K; // purani entries par khataId nahi
const pairKey = (a, b) => [a, b].sort().join(':');
const myKhatas = (me) => khatas.of(me);
const inKhata = (k, me) => !!k && k.members.includes(me);
async function loadKhatas() {
  for (const k of await store.khatas.all()) khatas.set(k._id, k);
  if (!khatas.has(LEGACY_K)) {
    const k = await store.khatas.create({ _id: LEGACY_K, members: [...IDS], pair: pairKey(...IDS), createdBy: IDS[0], nicknames: {} });
    await store.registers.claim('p:' + k.pair, k._id);
    khatas.set(k._id, k);
  }
}
async function khataBetween(a, b, by) {
  const pk = pairKey(a, b);
  const ex = khatas.pairOf(a, b);
  if (ex) return { k: ex, created: false };
  const id = 'k_' + crypto.randomBytes(9).toString('hex');
  const existing = async () => { // dono ne ek hi waqt QR/link khola: doosri koshish wala khata pehle se ban chuka
    const ref = await store.registers.get(REG.pair(pk));
    const k = (ref && await store.khatas.get(ref)) || await store.khatas.find({ pair: pk });
    if (k) khatas.set(k._id, k);
    return k;
  };
  if (!(await store.registers.claim(REG.pair(pk), id))) {
    const k = await existing();
    if (k) return { k, created: false };
    throw Object.assign(new Error('Thori der baad dobara koshish karo.'), { status: 409 });
  }
  let k;
  try { k = await store.khatas.create({ _id: id, members: [a, b], pair: pk, createdBy: by, nicknames: {} }); }
  catch (e) {
    await store.registers.release(REG.pair(pk), id).catch(() => {});
    if (e?.code !== 11000) throw e;
    k = await existing();
    if (!k) throw e;
    return { k, created: false };
  }
  khatas.set(k._id, k);
  return { k, created: true };
}
const publicUser = (id) => ({ id, name: nameOf(id), username: users.get(id)?.username || null });
function khataView(k, me) {
  if (k.type === 'group') {
    const ghost = (id) => (k.ghosts || []).find((g) => g.id === id);
    return {
      id: k._id, type: 'group', name: k.name, admin: k.admin, members: k.members, createdAt: k.createdAt,
      people: k.members.map((id) => (ghost(id) ? { id, name: ghost(id).name, ghost: true } : publicUser(id))),
      pending: k.admin === me ? (k.pending || []).map((p) => publicUser(p.id)) : [],
    };
  }
  const otherId = k.members.find((m) => m !== me);
  return { id: k._id, type: 'pair', members: k.members, other: publicUser(otherId), nickname: k.nicknames?.[me] || '', createdAt: k.createdAt };
}

// Token PIN se juda hai: PIN badlo to purane sab login khud band. Har token 180 din chalta hai (app khud naya leti rehti hai).
const TOKEN_DAYS = 180;
// Purane accounts ka token PIN se juda; naye accounts ka tokenKey se
const keyOfUser = (u) => (u.pinHash || u.tokenKey || '') + (u.tokenGen ? ':' + u.tokenGen : ''); // tokenGen badla = purane sab login band
const sign = (u, exp) => crypto.createHmac('sha256', SECRET).update(exp ? `${u._id}:${keyOfUser(u)}:${exp}` : `${u._id}:${keyOfUser(u)}`).digest('hex');
// Token: id.muddat.device.dastakhat (device = session; device hataya to token band). Purane tokens bina device ke.
const tokenFor = (u, sid) => { const exp = Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400; return sid ? `${u._id}.${exp}.${sid}.${sign(u, `${exp}:${sid}`)}` : `${u._id}.${exp}.${sign(u, exp)}`; };
const sidOf = (tok) => { const p = String(tok || '').split('.'); return p.length === 4 ? p[2] : null; };
const LEGACY_UNTIL = Date.parse('2027-02-01T00:00:00Z'); // purane (bina muddat) tokens sirf tab tak, app inhein khud badal deti hai
const safeEq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function userFromToken(tok) {
  const parts = String(tok || '').split('.');
  const u = users.get(parts[0]);
  if (!u) return null;
  if (parts.length === 4) {
    const exp = Number(parts[1]);
    if (!(exp > Date.now() / 1000) || !/^s[A-Za-z0-9_-]{8,40}$/.test(parts[2])) return null;
    return safeEq(parts[3], sign(u, `${parts[1]}:${parts[2]}`)) ? u : null;
  }
  if (parts.length === 3) {
    const exp = Number(parts[1]);
    if (!(exp > Date.now() / 1000)) return null;
    return safeEq(parts[2], sign(u, parts[1])) ? u : null;
  }
  if (parts.length === 2 && u.pinHash && Date.now() < LEGACY_UNTIL) return safeEq(parts[1], sign(u)) ? u : null;
  return null;
}
const tokenExp = (tok) => { const p = String(tok || '').split('.'); return p.length >= 3 ? Number(p[1]) : 0; };
// PIN check bina server roke (scryptSync 0.1 CPU par ~1 second sab requests rok deta tha)
const scryptA = (pin, salt) => new Promise((ok, no) => crypto.scrypt(String(pin), salt, 32, (e, k) => (e ? no(e) : ok(k))));
const pinOkAsync = async (u, pin) => {
  const a = await scryptA(pin, u.pinSalt);
  const b = Buffer.from(u.pinHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const pinOk = (u, pin) => {
  const a = Buffer.from(hashPin(pin, u.pinSalt), 'hex');
  const b = Buffer.from(u.pinHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Ghalat PIN ki had: ek phone/IP se 8 dafa ghalat to 10 minute ruko.
// Aur poore account par (har jagah se mila kar) 20 dafa ghalat to 1 ghanta band, taake koi bohat se IPs se PIN na dhoonde.
const acctFails = new Map();
const acctLocked = (id) => { const t = acctFails.get(id); return t && Date.now() - t.at < 3600e3 && t.n >= 20; };
const acctFail = (id) => { const t = acctFails.get(id); if (!t || Date.now() - t.at > 3600e3) acctFails.set(id, { n: 1, at: Date.now() }); else t.n++; };
const tries = new Map();
function limited(key) {
  const t = tries.get(key);
  if (!t || Date.now() - t.at > 10 * 60 * 1000) return false;
  return t.n >= 8;
}
function fail(key) {
  const t = tries.get(key);
  if (!t || Date.now() - t.at > 10 * 60 * 1000) tries.set(key, { n: 1, at: Date.now() });
  else t.n++;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, store: store.kind }));
app.get('/api/people', (_req, res) => res.json({ people: publicPeople() }));

app.post('/api/login', async (req, res, next) => { try {
  const id = String(req.body?.user || '');
  const u = users.get(id);
  const key = `${clientIp(req)}:${id}`;
  if (!u || !u.pinHash) return res.status(400).json({ error: 'Account chunein.' });
  // Jis purane account se Google jud chuka, us ka PIN login band (ek hi darwaza: Google)
  if (pinLocked.has(id) || u.googleSub) return res.status(403).json({ error: 'Is account ka PIN login hifazat ke liye band hai. Google se login karein.', google: true });
  if (limited(key)) return res.status(429).json({ error: 'Bohat dafa ghalat PIN. 10 minute baad koshish karein.' });
  if (acctLocked(id)) return res.status(429).json({ error: 'Is account par bohat ghalat koshishein hui hain. 1 ghante baad koshish karein.' });
  if (!(await pinOkAsync(u, String(req.body?.pin || '').slice(0, 12)))) {
    fail(key); acctFail(id);
    return res.status(401).json({ error: 'PIN ghalat hai. Dobara likhein.' });
  }
  tries.delete(key);
  res.json(await loginReply(u, req, 'pin'));
} catch (e) { next(e); } });

/* ---------------- Google / bina login ---------------- */
app.get('/api/auth/config', (_req, res) => res.json({ googleClientId: google.clientId }));
const guestHits = new Map(); let guestAll = 0; setInterval(() => { guestHits.clear(); guestAll = 0; }, 3600e3).unref();
app.post('/api/auth/guest', async (req, res, next) => {
  try {
    const ip = clientIp(req);
    const n = (guestHits.get(ip) || 0) + 1; guestHits.set(ip, n);
    // Ek IP se 10, aur poori app mein ek ghante mein had (koi lakhon khaali accounts bana kar database na bhar de)
    if (n > 10 || ++guestAll > Number(process.env.GUEST_PER_HOUR || 2000)) return res.status(429).json({ error: 'Bohat naye account ban gaye. Thori der baad, ya Google se login karo.' });
    const u = await newUser({ name: 'Mehmaan', guest: true });
    res.status(201).json(await loginReply(u, req, 'guest'));
  } catch (e) { next(e); }
});
// Google se login: is Google ka account ho to wohi khulega, warna naya banega (ek Google = ek account)
app.post('/api/auth/google', async (req, res, next) => {
  try {
    const g = await google.verify(req.body?.credential);
    let u = byGoogle(g.sub);
    const created = !u;
    if (!u) u = await newUser({ name: cleanName(g.name) || g.email.split('@')[0], googleSub: g.sub, email: g.email });
    res.status(created ? 201 : 200).json({ ...(await loginReply(u, req, 'google')), created });
  } catch (e) { next(e); }
});
// Naya device QR se: purane phone ke QR ka code. Sirf 2 minute, ek dafa, aur 5 se zyada devices nahi.
const linkHits = new Map(); setInterval(() => linkHits.clear(), 600e3).unref();
app.post('/api/auth/link', async (req, res, next) => {
  try {
    const ip = clientIp(req);
    const n = (linkHits.get(ip) || 0) + 1; linkHits.set(ip, n);
    if (n > 20) return res.status(429).json({ error: 'Bohat koshishein. 10 minute baad.' });
    const v = await sessions.useLink(req.body?.code);
    const u = v && users.get(v.user);
    if (!u || u.deleted) return res.status(400).json({ error: 'Yeh QR purana ho gaya ya pehle istemal ho chuka. Doosre phone par naya QR kholo.' });
    const by = v.by ? (await sessions.get(v.by))?.name || '' : '';
    const r = await loginReply(u, req, 'link', { by });
    if (!r) return res.status(409).json({ error: `Is account par pehle hi ${MAX_DEVICES} devices jude hain. Pehle koi device hatao (Settings > Devices).` });
    if (v.by) await sessions.event(v.by, 'linked', (await sessions.get(sidOf(r.token)))?.name || '');
    broadcast('devices', { at: Date.now() }, u._id);
    res.json(r);
  } catch (e) { next(e); }
});

/* ---------------- reminders (scheduled ping) ---------------- */
const rsTxt = (n) => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
const pkNow = (d = new Date()) => {
  const t = new Date(d.getTime() + 5 * 3600 * 1000); // Pakistan time (UTC+5)
  return { date: t.toISOString().slice(0, 10), month: t.toISOString().slice(0, 7), day: t.getUTCDate(), mins: t.getUTCHours() * 60 + t.getUTCMinutes() };
};
function balanceLine(balance, me) {
  if (!balance.amount) return 'Hisaab bilkul barabar hai.';
  return balance.from === me
    ? `Abhi aap ne ${nameOf(balance.to)} ko ${rsTxt(balance.amount)} dene hain.`
    : `Abhi ${nameOf(balance.from)} ne aap ko ${rsTxt(balance.amount)} dene hain.`;
}
// Ek kaam sirf ek dafa (cron ping aur andar ka timer ek saath chalein to bhi notification do dafa na jaye):
// pehle key banane ki koshish; key pehle se ho (duplicate) to kaam ho chuka.
async function once(key, fn) {
  try { await store.meta.create({ _id: key, value: new Date().toISOString() }); }
  catch (e) { if (e?.code === 11000) return false; throw e; }
  await fn();
  return true;
}

// Sirf un khaton ka hisaab jin ke kisi bande ne notifications on ki hain, aur ek waqt mein thore thore (memory na bhare)
// Saari entries nahi parhte: har khate ka save wala hisaab + sirf aaj ki entries (pehle roz har khate ki har entry parhi jati thi)
async function* booksFor(today) {
  const subbed = new Set(await store.subs.users());
  const list = [...khatas.values()].filter((k) => k.members.some((m) => subbed.has(m)));
  for (let i = 0; i < list.length; i += 200) {
    const part = list.slice(i, i + 200);
    const [sums, rows] = await Promise.all([balancesFor(part), today ? store.entries.onDay(part.map((k) => k._id), today) : []]);
    const byK = new Map();
    for (const r of rows) { const k = kOf(r); if (!byK.has(k)) byK.set(k, []); byK.get(k).push(r); }
    for (const k of part) {
      const sum = sums.get(k._id);
      yield { k, rows: byK.get(k._id) || [], sum, balance: sum.kind === 'pair' ? sum.balance : null, pairs: sum.kind === 'group' ? sum.pairs : null };
    }
  }
}
let remindBusy = null; // ek waqt mein ek hi reminder run
function runReminders(now, force) {
  if (!remindBusy) remindBusy = runRemindersNow(now, force).finally(() => { remindBusy = null; });
  return remindBusy;
}
async function runRemindersNow(now, force) {
  const t = pkNow(now);
  const done = [];

  // Raat 10 baje: aaj ka hisaab (har bande ko ek hi notification, sab khaton ka)
  if (force === 'daily' || t.mins >= 21 * 60 + 45) {
    const ran = await once(`daily:${t.date}`, async () => {
      const per = new Map();
      for await (const b of booksFor(t.date)) {
        const n = b.rows.filter((r) => r.date === t.date && (isGroup(b.k) || r.type !== 'expense' || Number(r.shares?.[other(r.paidBy, b.k.members)] || 0) > 0)).length;
        for (const m of b.k.members) {
          if (!users.has(m)) continue; // sirf-naam wale log
          const x = per.get(m) || { n: 0, open: [] };
          x.n += n;
          if (b.balance?.amount > 0) x.open.push(b.balance);
          for (const p of b.pairs || []) if (p.from === m || p.to === m) x.open.push(p);
          per.set(m, x);
        }
      }
      const jobs = [];
      for (const [me, x] of per) {
        let line;
        if (!x.open.length) line = 'Sab hisaab barabar hai.';
        else if (x.open.length === 1) line = balanceLine(x.open[0], me);
        else {
          const lene = x.open.filter((b) => b.to === me).reduce((s, b) => s + b.amount, 0);
          const dene = x.open.filter((b) => b.from === me).reduce((s, b) => s + b.amount, 0);
          line = `Kul: ${rsTxt(lene)} lene, ${rsTxt(dene)} dene.`;
        }
        const body = x.n
          ? `Aaj ${x.n} ${x.n === 1 ? 'entry' : 'entries'} likhi gayi. ${line}`
          : `Aaj koi kharcha ya len-den hua? Abhi likh lo. ${line}`;
        jobs.push([me, body]);
      }
      // Ek ek kar ke nahi, 20 ek saath (hazaron logon ko bhi jaldi)
      await pool(jobs, 20, ([me, body]) => push.notify(me, { title: 'Aaj ka hisaab', body, tag: 'daily', url: '/' }));
    });
    if (ran) done.push('daily');
  }

  // Har mahine 1 se 5 tareekh: pichla hisaab clear karo (har khata alag)
  // (Din mein ek hi dafa poora scan: pehle har 5 minute sab entries parhi jati thin)
  if (force === 'monthly' || (t.day >= 1 && t.day <= 5 && t.mins >= 9 * 60 && t.mins < 21 * 60 && !(await store.meta.get(`monthly-scan:${t.date}`)))) {
    let any = false;
    for await (const b of booksFor()) {
      if (b.sum.kind !== 'pair') continue; // group: roz wali notification kaafi
      const due = duesBefore(b.sum, t.month);
      if (!(due.amount > 0)) continue;
      const ran = await once(`monthly:${t.date}:${b.k._id}`, async () => {
        const url = '/?khata=' + b.k._id;
        await push.notify(due.from, { title: 'Pichle mahine ka hisaab', body: `Aap ne ${nameOf(due.to)} ko pichle mahine ke ${rsTxt(due.amount)} dene hain. Clear kar do.`, tag: 'monthly-' + b.k._id, url });
        await push.notify(due.to, { title: 'Pichle mahine ka hisaab', body: `${nameOf(due.from)} ne aap ko pichle mahine ke ${rsTxt(due.amount)} dene hain.`, tag: 'monthly-' + b.k._id, url });
      });
      any = any || ran;
    }
    if (!force) await once(`monthly-scan:${t.date}`, async () => {}).catch(() => {});
    if (any) done.push('monthly');
  }
  return { at: t, done };
}

// (Pehle yahan "poora khata saaf" karne ka admin raasta tha. Security ke liye hata diya: data sirf app se mitta hai.)

app.all('/api/cron/tick', async (req, res, next) => {
  try {
    if (process.env.CRON_SECRET && !safeEq(req.get('x-cron-key') || '', process.env.CRON_SECRET)) return res.status(401).json({ error: 'nahi' });
    // Test ke liye: sirf secret ke saath waqt badal sakte hain
    const isTest = !PROD && safeEq(req.get('x-cron-key') || '', SECRET); // waqt badalna sirf local test mein
    const now = isTest && req.query.now ? new Date(req.query.now) : new Date();
    res.json(await runReminders(now, isTest ? req.query.force : undefined));
  } catch (e) { next(e); }
});

// Business payout (bahar ke software se, sirf secret key ke saath)
hookRoutes(app, store, { users: () => [...IDS, ...payoutAllow], prod: PROD, onMine: (me) => broadcast('mine', { at: Date.now() }, me), notify: (...a) => push.notify(...a) });

// Is ke baad har cheez ke liye login zaroori
app.use('/api', async (req, res, next) => {
  try {
    const tok = req.get('x-khata-token');
    let u = userFromToken(tok); // token URL mein kabhi nahi (logs / history mein chala jata)
    let sid = u ? sidOf(tok) : null;
    if (!u && req.path === '/stream' && req.query.s) { // stream ticket
      const [id, exp, tsid, sig] = String(req.query.s).split('.');
      if (users.get(id) && Number(exp) > Date.now() / 1000 && safeEq(sig, ticketSig(id, exp, tsid))) { u = users.get(id); sid = tsid === '-' ? null : tsid; }
    }
    if (!u || u.deleted) return res.status(401).json({ error: 'Dobara login karein.' });
    if (sid) { // device hata diya to yeh token band
      const s = await sessions.get(sid);
      if (!s || s.user !== u._id) return res.status(401).json({ error: 'Yeh device hata diya gaya. Dobara login karein.' });
      sessions.touch(s, req);
    } // purana token (bina device): app khud /session/start se device banwa leti hai; "baqi sab se log out" purane sab band karta hai
    req.me = u._id; req.sid = sid;
    next();
  } catch (e) { next(e); }
});

/* ---------------- mera account ---------------- */
app.get('/api/account', (req, res) => res.set('Cache-Control', 'no-store').json(profileOf(users.get(req.me))));
// Sab phones se log out (phone gum ho jaye): purane sab tokens band, is phone ko naya token
async function logoutOthers(req, res, next) {
  try {
    const u = users.get(req.me);
    let sid = req.sid;
    if (!sid) sid = (await sessions.create(u, req, 'upgrade', { hint: devHint(req) }))._id;
    await sessions.removeAll(u._id, sid);
    const updated = await store.users.update(u._id, { tokenGen: (u.tokenGen || 0) + 1 }); // purane (bina device) tokens bhi band
    users.set(u._id, updated);
    await sessions.event(sid, 'others_out');
    for (const r of [...(streams.get(u._id) || [])]) r.end(); // baqi phones ka live connection bhi band
    res.json({ token: tokenFor(updated, sid) });
  } catch (e) { next(e); }
}
app.post('/api/account/logout-all', logoutOthers);
app.post('/api/devices/logout-others', logoutOthers);

/* ---------------- devices ---------------- */
// Purane token wala phone apna device banwaye (app khud karti hai)
app.post('/api/session/start', async (req, res, next) => {
  try {
    const u = users.get(req.me);
    if (req.sid) return res.json({ token: req.get('x-khata-token') });
    const s = await sessions.create(u, req, 'upgrade', { hint: devHint(req) });
    res.json({ token: tokenFor(users.get(u._id), s._id) });
  } catch (e) { next(e); }
});
app.post('/api/session/logout', async (req, res, next) => {
  try { if (req.sid) await sessions.remove(req.sid); broadcast('devices', { at: Date.now() }, req.me); res.json({ ok: true }); } catch (e) { next(e); }
});
const maskIp = (ip = '') => (ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.replace(/\.\d+$/, '.…'));
app.get('/api/devices', async (req, res, next) => {
  try {
    const list = (await sessions.list(req.me)).map((s) => ({ id: s._id, name: s.name, via: s.via, app: !!s.app, place: s.place || {}, ip: maskIp(s.ip), createdAt: s.createdAt, lastSeen: (s._id === req.sid ? new Date().toISOString() : s.lastSeen), writes: s.writes || 0, events: s.events || [], current: s._id === req.sid }));
    res.set('Cache-Control', 'no-store').json({ max: MAX_DEVICES, current: req.sid, list });
  } catch (e) { next(e); }
});
const codeHits = new Map(); setInterval(() => codeHits.clear(), 3600e3).unref();
app.post('/api/devices/link-code', async (req, res, next) => {
  try {
    const n = (codeHits.get(req.me) || 0) + 1; codeHits.set(req.me, n);
    if (n > 40) return res.status(429).json({ error: 'Thori der baad.' });
    const list = await sessions.list(req.me);
    if (list.length >= MAX_DEVICES) return res.status(409).json({ error: `Pehle hi ${MAX_DEVICES} devices jude hain. Naya jodne se pehle koi purana hatao.`, full: true });
    res.json(await sessions.linkCode(users.get(req.me), req.sid));
  } catch (e) { next(e); }
});
app.post('/api/devices/:sid/logout', async (req, res, next) => {
  try {
    const s = await sessions.get(req.params.sid);
    if (!s || s.user !== req.me) return res.status(404).json({ error: 'Yeh device nahi mila.' });
    if (s._id === req.sid) return res.status(400).json({ error: 'Yeh yahi device hai. Is ke liye Log out dabao.' });
    await sessions.remove(s._id);
    if (req.sid) await sessions.event(req.sid, 'removed', s.name);
    for (const r of [...(streams.get(req.me) || [])]) if (r.sid === s._id) r.end();
    broadcast('devices', { at: Date.now() }, req.me);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// App lock PIN bhool gaye: Google se tasdeeq ho jaye to lock hatao (data wahin rehta hai)
app.post('/api/account/verify-google', async (req, res, next) => {
  try {
    const u = users.get(req.me);
    if (!u.googleSub) return res.status(400).json({ error: 'Is account se Google juda nahi.' });
    const g = await google.verify(req.body?.credential);
    if (g.sub !== u.googleSub) return res.status(403).json({ error: 'Yeh woh Google account nahi jo is account se juda hai.' });
    if (req.sid) await sessions.event(req.sid, 'unlock');
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// Is account se Google jodo. Agar yeh Google pehle se kisi aur account se juda hai to 409: app poochegi kya karna hai.
app.post('/api/account/google', async (req, res, next) => {
  try {
    const u = users.get(req.me);
    const g = await google.verify(req.body?.credential);
    const other = byGoogle(g.sub);
    if (other && other._id !== u._id) {
      // Ghalti se Google se naya (khaali) account ban gaya tha? To Google us se hata kar is account se jod do.
      if (await emptyAccount(other)) await dropUser(other);
      else return res.status(409).json({ error: 'Is Google se pehle hi ek account bana hua hai.', conflict: true, email: g.email });
    }
    if (u.googleSub && u.googleSub !== g.sub) return res.status(400).json({ error: 'Is account se pehle hi doosra Google juda hai.' });
    if (u.googleSub !== g.sub && !(await store.registers.claim(REG.google(g.sub), u._id))) {
      return res.status(409).json({ error: 'Is Google se pehle hi ek account bana hua hai.', conflict: true, email: g.email });
    }
    const patch = { googleSub: g.sub, email: g.email, guest: false };
    if (!u.pinHash && (!u.name || u.name === 'Mehmaan')) patch.name = cleanName(g.name) || u.name;
    const updated = await store.users.update(u._id, patch);
    users.set(u._id, updated);
    res.json(profileOf(updated));
  } catch (e) { next(e); }
});
app.post('/api/account/username', async (req, res, next) => {
  try {
    const s = normUser(req.body?.username);
    if (!userOk(s)) return res.status(400).json({ error: 'Username 3 se 20 huroof: a-z, 0-9, _ ya . (pehla harf a-z).' });
    if (userTaken(s, req.me)) return res.status(409).json({ error: `@${s} pehle se kisi ka hai. Koi aur rakho.` });
    const old = users.get(req.me)?.username;
    if (old === s) return res.json(profileOf(users.get(req.me)));
    if (!(await store.registers.claim(REG.user(s), req.me))) return res.status(409).json({ error: `@${s} pehle se kisi ka hai. Koi aur rakho.` });
    let updated;
    try { updated = await store.users.update(req.me, { username: s }); }
    catch (e) { await store.registers.release(REG.user(s), req.me).catch(() => {}); throw e; }
    users.set(req.me, updated);
    if (old) await store.registers.release(REG.user(old), req.me).catch(() => {});
    res.json(profileOf(updated));
  } catch (e) {
    if (e?.code === 11000) return res.status(409).json({ error: 'Yeh username pehle se kisi ka hai.' });
    next(e);
  }
});
app.post('/api/account/name', async (req, res, next) => {
  try {
    if (isMember(req.me)) return res.status(400).json({ error: 'Is account ka naam abhi nahi badal sakta.' });
    const name = cleanName(req.body?.name);
    if (name.length < 2) return res.status(400).json({ error: 'Naam likho.' });
    const updated = await store.users.update(req.me, { name });
    users.set(req.me, updated);
    res.json(profileOf(updated));
  } catch (e) { next(e); }
});

// Account hamesha ke liye mitao (Play Store ki shart). Apna sara Mera Hisaab, notifications, payout key, requests mit jate hain.
// Doston ke khaton ki entries un ka bhi hisaab hain: woh rehti hain, magar aap ka naam / email / Google / username hat jata hai.
app.post('/api/account/delete', async (req, res, next) => {
  try {
    if (req.body?.confirm !== 'DELETE') return res.status(400).json({ error: 'Tasdeeq nahi hui.' });
    if (isMember(req.me)) return res.status(400).json({ error: 'Ye purana khaas account hai, is ko delete nahi kar sakte.' });
    const id = req.me;
    const u = users.get(id);
    await Promise.all(['accounts', 'ptx', 'contacts', 'prefs', 'links'].map((c) => store[c].removeWhere({ owner: id })));
    await Promise.all([store.subs.removeWhere({ user: id }), store.invites.removeWhere({ from: id }), store.invites.removeWhere({ to: id })]);
    const hk = (await store.meta.get('hook:' + id).catch(() => null))?.value?.hash;
    if (hk) await store.meta.remove('hookkey:' + hk).catch(() => {});
    await store.meta.remove('hook:' + id).catch(() => {});
    if (payoutAllow.delete(id)) await savePayoutAllow().catch(() => {}); // Business payout ki ijazat bhi khatam
    await sessions.removeAll(id);
    const updated = await store.users.wipe(id,
      { name: 'Deleted user', deleted: true, deletedAt: new Date().toISOString(), tokenKey: crypto.randomBytes(24).toString('hex'), tokenGen: (u?.tokenGen || 0) + 1 },
      ['username', 'googleSub', 'email', 'pinHash', 'pinSalt', 'guest']);
    if (updated) users.set(id, updated);
    // Username aur Google register se bhi azaad (koi aur le sake)
    if (u?.username) await store.registers.release(REG.user(u.username), id).catch(() => {});
    if (u?.googleSub) await store.registers.release(REG.google(u.googleSub), id).catch(() => {});
    for (const r of [...(streams.get(id) || [])]) r.end();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------------- khate: dost jodna (QR, username, link) ---------------- */
// Code: q (QR, 5 minute) ya l (WhatsApp link, 7 din). Andar banane wale ki id + muddat + dastakhat.
const codeSig = (kind, id, exp) => crypto.createHmac('sha256', SECRET).update(`khata:${kind}:${id}:${exp}`).digest('hex').slice(0, 32);
const makeCode = (kind, id, secs) => { const exp = Math.floor(Date.now() / 1000) + secs; return `${kind}.${id}.${exp}.${codeSig(kind, id, exp)}`; };
function readCode(code, kind) {
  const m = /^([qljc])\.([A-Za-z0-9_-]{1,80})\.(\d{10})\.([a-f0-9]{32})$/.exec(String(code || '').trim());
  if (!m || m[1] !== kind) return { error: 'Yeh code sahi nahi.' };
  if (Number(m[3]) < Date.now() / 1000) return { error: kind === 'q' ? 'QR purana ho gaya. Dost se naya QR dikhane ko kaho.' : 'Link purana ho gaya. Naya link mangwao.' };
  if (!safeEq(m[4], codeSig(m[1], m[2], m[3])) || (['q', 'l'].includes(kind) && !users.has(m[2]))) return { error: 'Yeh code sahi nahi.' };
  return { id: m[2] };
}
// Dawat ke links hamesha apni asli site ke (Host header badal kar koi aur site ka link na banwa sake)
const baseUrl = (req) => (process.env.PUBLIC_URL || (PROD ? 'https://dosti-khata-1k80.onrender.com' : `${req.protocol}://${req.get('host')}`)).replace(/\/$/, '');
const asks = new Map(); setInterval(() => asks.clear(), 3600e3).unref();
const tooMany = (me) => { const n = (asks.get(me) || 0) + 1; asks.set(me, n); return n > 40; };
async function closeInvites(a, b, status) {
  for (const i of [...await store.invites.all({ from: a, to: b, status: 'pending' }), ...await store.invites.all({ from: b, to: a, status: 'pending' })].filter((x) => !x.group)) {
    await store.invites.update(String(i._id), { status });
  }
}
// Do logon ka khata shuru (pehle se ho to wohi)
async function startKhata(me, otherId, how) {
  if (otherId === me) throw Object.assign(new Error('Apne saath khata nahi ban sakta.'), { status: 400 });
  const { k, created } = await khataBetween(me, otherId, me);
  await closeInvites(me, otherId, 'accepted');
  broadcast('khatas', { at: Date.now() }, k.members);
  if (created) push.notify(otherId, { title: 'Naya khata', body: `${nameOf(me)} ne aap ke saath khata shuru kiya${how ? ` (${how})` : ''}.`, tag: 'khata-' + k._id, url: '/?khata=' + k._id }).catch(() => {});
  return { khata: khataView(k, me), created };
}

app.get('/api/khatas/qr', (req, res) => res.set('Cache-Control', 'no-store').json({ code: makeCode('q', req.me, 300), ttl: 300, username: users.get(req.me)?.username || null }));
app.post('/api/khatas/join', async (req, res, next) => { // QR scan: foran khata
  try {
    if (tooMany(req.me)) return res.status(429).json({ error: 'Thori der baad.' });
    const c = readCode(req.body?.code, 'q');
    if (c.error) return res.status(400).json({ error: c.error });
    res.json(await startKhata(req.me, c.id, 'QR'));
  } catch (e) { next(e); }
});
app.post('/api/khatas/link', (req, res) => {
  const code = makeCode('l', req.me, 7 * 86400);
  res.json({ code, url: `${baseUrl(req)}/?k=${encodeURIComponent(code)}` });
});
app.post('/api/khatas/link/info', (req, res) => {
  const c = readCode(req.body?.code, 'l');
  if (c.error) return res.status(400).json({ error: c.error });
  if (c.id === req.me) return res.status(400).json({ error: 'Yeh aap ka apna link hai. Dost ko bhejo.' });
  const ex = khatas.pairOf(req.me, c.id);
  res.json({ from: publicUser(c.id), existing: ex ? ex._id : null });
});
app.post('/api/khatas/link/accept', async (req, res, next) => { // link khol kar "haan": khata shuru
  try {
    if (tooMany(req.me)) return res.status(429).json({ error: 'Thori der baad.' });
    const c = readCode(req.body?.code, 'l');
    if (c.error) return res.status(400).json({ error: c.error });
    res.json(await startKhata(req.me, c.id, 'link'));
  } catch (e) { next(e); }
});
app.post('/api/khatas/request', async (req, res, next) => { // username se request
  try {
    if (tooMany(req.me)) return res.status(429).json({ error: 'Bohat requests. Thori der baad.' });
    const name = normUser(req.body?.username);
    const to = byUsername(name);
    if (!to) return res.status(404).json({ error: `@${name || '...'} naam ka koi account nahi mila.` });
    if (to._id === req.me) return res.status(400).json({ error: 'Yeh aap ka apna username hai.' });
    const ex = khatas.pairOf(req.me, to._id);
    if (ex) return res.json({ khata: khataView(ex, req.me), exists: true });
    // Us ne pehle hi mujhe request bheji hui hai? To seedha khata
    if ((await store.invites.all({ from: to._id, to: req.me, status: 'pending' })).some((i) => !i.group)) return res.json(await startKhata(req.me, to._id));
    if ((await store.invites.all({ from: req.me, to: to._id, status: 'pending' })).some((i) => !i.group)) return res.json({ sent: true, again: true, to: publicUser(to._id) });
    await store.invites.create({ from: req.me, to: to._id, status: 'pending' });
    broadcast('khatas', { at: Date.now() }, [req.me, to._id]);
    push.notify(to._id, { title: 'Khata request', body: `${nameOf(req.me)} (@${users.get(req.me)?.username}) aap ke saath khata shuru karna chahta hai.`, tag: 'req-' + req.me, url: '/?requests=1' }).catch(() => {});
    res.status(201).json({ sent: true, to: publicUser(to._id) });
  } catch (e) { next(e); }
});
app.post('/api/khatas/requests/:id/:act', async (req, res, next) => {
  try {
    const inv = /^[a-f0-9]{24}$/.test(req.params.id) ? await store.invites.get(req.params.id) : null;
    if (!inv || inv.status !== 'pending') return res.status(404).json({ error: 'Request nahi mili.' });
    const act = req.params.act;
    if (act === 'cancel') {
      if (inv.from !== req.me) return res.status(403).json({ error: 'Sirf bhejne wala wapas le sakta hai.' });
      await store.invites.update(String(inv._id), { status: 'cancelled' });
      broadcast('khatas', { at: Date.now() }, [inv.from, inv.to]);
      return res.json({ ok: true });
    }
    if (inv.to !== req.me) return res.status(403).json({ error: 'Yeh request aap ke liye nahi.' });
    if (act === 'reject') {
      await store.invites.update(String(inv._id), { status: 'rejected' });
      broadcast('khatas', { at: Date.now() }, [inv.from, inv.to]);
      return res.json({ ok: true });
    }
    if (act !== 'accept') return res.status(400).json({ error: 'Ghalat kaam.' });
    if (inv.group) { // group ki dawat: seedha shamil
      let k = khatas.get(inv.group);
      if (!isGroup(k)) { await store.invites.update(String(inv._id), { status: 'cancelled' }); return res.status(404).json({ error: 'Yeh group ab nahi raha.' }); }
      if (!k.members.includes(req.me)) {
        if (k.members.length >= GROUP_MAX) return res.status(400).json({ error: 'Group bhar gaya hai.' });
        k = await saveK(k, { members: [...k.members, req.me], pending: (k.pending || []).filter((p) => p.id !== req.me) });
      }
      await store.invites.update(String(inv._id), { status: 'accepted' });
      tellK(k);
      push.notify(inv.from, { title: k.name, body: `${nameOf(req.me)} group mein aa gaya.`, tag: 'gacc-' + k._id, url: '/?khata=' + k._id }).catch(() => {});
      return res.json({ khata: khataView(k, req.me), created: false });
    }
    const r = await startKhata(req.me, inv.from);
    push.notify(inv.from, { title: 'Request qabool', body: `${nameOf(req.me)} ne aap ki khata request qabool kar li.`, tag: 'req-ok-' + req.me, url: '/?khata=' + r.khata.id }).catch(() => {});
    res.json(r);
  } catch (e) { next(e); }
});

/* ---------------- Group khata ---------------- */
// Har do logon ka alag hisaab (jis ka karz hai usi ko dena). Admin = banane wala. Zyada se zyada 50 log.
const GROUP_MAX = 50;
const isGroup = (k) => k?.type === 'group';
const ghostOf = (k, id) => (k?.ghosts || []).find((g) => g.id === id);
const nameIn = (k, id) => ghostOf(k, id)?.name || nameOf(id);
const rowsOfK = (k) => store.entries.inKhatas([k._id]);
async function saveK(k, patch) { const u = await store.khatas.update(k._id, patch); khatas.set(k._id, u); return u; }
const tellK = (k) => broadcast('khatas', { at: Date.now() }, k.members.filter((m) => users.has(m)));
const isFriend = (a, b) => !!khatas.pairOf(a, b);
async function memberBalanced(k, id) {
  const gl = (await balancesFor([k])).get(k._id);
  return !(gl.pairs || []).some((b) => b.from === id || b.to === id);
}
function groupOr404(req, res, adminOnly) {
  const k = khatas.get(req.params.id);
  if (!isGroup(k) || !inKhata(k, req.me)) { res.status(404).json({ error: 'Group nahi mila.' }); return null; }
  if (adminOnly && k.admin !== req.me) { res.status(403).json({ error: 'Yeh kaam sirf group ka admin kar sakta hai.' }); return null; }
  return k;
}
// Ghost (sirf naam) ki jagah asli banda: group aur us ki sab entries mein
// Sab entries aur group ek saath (transaction): beech mein kuch toote to kuch bhi na badle, aadha hisaab na bane
async function replaceMember(k, oldId, newId) {
  if (k.members.includes(newId)) throw Object.assign(new Error('Yeh banda pehle se group mein hai.'), { status: 400 });
  const list = [];
  for (const r of await rowsOfK(k)) {
    const patch = {};
    if (r.paidBy === oldId) patch.paidBy = newId;
    if (r.from === oldId) patch.from = newId;
    if (r.to === oldId) patch.to = newId;
    if (r.shares && oldId in r.shares) { const sh = { ...r.shares, [newId]: r.shares[oldId] }; delete sh[oldId]; patch.shares = sh; }
    if (Object.keys(patch).length) list.push({ id: r._id, patch });
  }
  const kPatch = {
    members: k.members.map((m) => (m === oldId ? newId : m)),
    ghosts: (k.ghosts || []).map((g) => (g.id === oldId ? { ...g, claimedBy: newId } : g)),
    pending: (k.pending || []).filter((p) => p.id !== newId),
  };
  const u = await store.tx(async (session) => {
    await store.entries.bulkPatch(list, session);
    return store.khatas.update(k._id, kPatch, session);
  });
  khatas.set(k._id, u);
  refreshBalance(u).catch(() => {});
  return u;
}

/* ---- bana hua hisaab (balances): har khate ka hisaab save, har dafa saari entries jodni na parein ---- */
const r2 = (n) => Math.round(Number(n) * 100) / 100;
function ledgerSummary(k, rows) { return summaryFromRows(rows, k.members, isGroup(k)); }
async function refreshBalance(k) {
  const at = Date.now(); // entries parhne se pehle ka waqt: is ke baad koi tabdeeli = purana hisaab
  const data = ledgerSummary(k, await rowsOfK(k));
  await store.balances.put(k._id, at, data);
  return data;
}
// Ek entry badli: save wale hisaab mein sirf woh jodo / ghatao (saari entries dobara na parho).
// Shart: save ke baad is entry ke siwa kuch na badla ho, warna (ya purani tareekh ki entry ho to) poora dobara.
async function updateBalance(k, action, before, after) {
  try {
    const t0 = Date.now();
    const [b] = await store.balances.get([k._id]);
    const id = String((after || before)?._id || '');
    if (b?.data?.v === BAL_V && id) {
      const [rows, gone] = await Promise.all([store.entries.inKhatasSince([k._id], b.at), store.gone.since([k._id], b.at)]);
      if (rows.every((r) => String(r._id) === id) && gone.every((g) => g.key === id)) {
        const next = applyChange(b.data, action, before, after, k.members, isGroup(k));
        if (next && await store.balances.cas(k._id, b.at, t0, next)) return next;
      }
    }
  } catch (e) { console.error('Hisaab (thora) nahi bana:', e.message); }
  return refreshBalance(k);
}
// Kai khaton ka hisaab: save wala, aur agar baad mein koi entry badli / miti ho to naya bana kar
async function balancesFor(list) {
  const ids = list.map((k) => k._id);
  const [saved, lastE, lastG] = await Promise.all([store.balances.get(ids), store.entries.lastChange(ids), store.gone.lastChange(ids)]);
  const byId = new Map(saved.map((b) => [b._id, b]));
  const out = new Map();
  for (const k of list) {
    const b = byId.get(k._id);
    const changed = Math.max(lastE.get(k._id) || 0, lastG.get(k._id) || 0);
    const ok = b && b.at >= changed && b.data?.v === BAL_V && b.data?.kind === (isGroup(k) ? 'group' : 'pair');
    out.set(k._id, ok ? b.data : await refreshBalance(k));
  }
  return out;
}
// Is mahine se pehle ke mahinon ka baqi (purana dueBefore, ab save wale hisaab se)
function duesBefore(sum, month) {
  let from = null, to = null, amount = 0;
  for (const d of sum?.dues || []) if (d.m < month) { from = d.from; to = d.to; amount = r2(amount + d.amount); }
  return { from, to, amount };
}
// prev: purani entry (badalte waqt). Jo banda group chhor chuka, us ka purana hissa bhi entry badalne par chalta rahe.
function cleanGroup(body, who, k, prev) {
  // payment = hisaab chukaya / wapas kiye. loan = udhaar diya (jis ko mile woh wapas dega). Hisaab dono ka ek jaisa
  // (from -> to), sirf naam alag, taake "Bilal se paise liye" badalne par "Bilal ne chukaye" na ban jaye.
  const type = body.type === 'payment' || body.type === 'loan' ? body.type : 'expense';
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!(amount > 0) || amount > 1e9) throw new Error('Raqam sahi likhein.');
  const date = isDay(body.date) ? body.date : pkNow().date; // tareekh na ho to Pakistan ki aaj (UTC wali kal/parson ho sakti thi)
  if (date > nextDay()) throw new Error('Aage ki tareekh nahi likh sakte.');
  if (date < '2000-01-01') throw new Error('Tareekh sahi likho.');
  const note = String(body.note || '').replace(/[<>]/g, '').slice(0, 120).trim();
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.time || '')) ? body.time : undefined;
  const base = { type, amount, date, time, note, updatedBy: who };
  const was = new Set(prev ? [prev.paidBy, prev.from, prev.to, ...Object.keys(prev.shares || {})].filter(Boolean) : []);
  const inG = (id) => typeof id === 'string' && (k.members.includes(id) || was.has(id));
  // Koi member doosron ke beech jhoota karz na likh sake: apna diya kharcha / apni payment. Admin sab ka likh sakta hai.
  const admin = k.admin === who;
  if (type !== 'expense') {
    if (!inG(body.from) || !inG(body.to) || body.from === body.to) throw new Error('Kis ne kis ko diye? chunein.');
    if (!admin && body.from !== who && body.to !== who) throw new Error('Sirf woh payment likh sakte ho jis mein aap ne diye ya aap ko mile. Baqi admin likhe.');
    return { ...base, category: type, from: body.from, to: body.to };
  }
  if (!inG(body.paidBy)) throw new Error('Kis ne pay kiya? chunein.');
  if (!admin && body.paidBy !== who) throw new Error('Sirf apna diya hua kharcha likh sakte ho. Kisi aur ka admin likhe.');
  const shares = {};
  let sum = 0;
  const given = body.shares && typeof body.shares === 'object' && !Array.isArray(body.shares) ? body.shares : {};
  if (Object.keys(given).length > GROUP_MAX + 10) throw new Error('Hissa sirf group ke logon ka.');
  for (const [id, v] of Object.entries(given)) {
    if (!inG(id)) throw new Error('Hissa sirf group ke logon ka.');
    const n = Math.round(Number(v) * 100) / 100;
    if (!(n >= 0)) throw new Error('Hissa sahi likhein.');
    if (n > 0) { shares[id] = n; sum += n; }
  }
  if (!Object.keys(shares).length) throw new Error('Kharcha kin mein baantna hai? chunein.');
  if (Math.abs(sum - amount) > 0.05) throw new Error('Sab ke hisson ka jama kul raqam ke barabar ho.');
  const CATS = ['khana', 'chai', 'sauda', 'program', 'petrol', 'kiraya', 'ghar', 'bill', 'salon', 'kapray', 'dawai', 'ticket', 'other'];
  return { ...base, category: CATS.includes(body.category) ? body.category : 'other', paidBy: body.paidBy, split: body.split === 'custom' ? 'custom' : 'equal', shares };
}
// Kaam thore thore ek saath (n tak), ghalti ho to baqi chalte rahein
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const x = items[i++]; try { await fn(x); } catch { /* ek ki ghalti baqi na roke */ } }
  }));
}
async function tellGroup(k, row, action, me) {
  try {
    const by = nameIn(k, me);
    const note = row.note ? `: ${row.note}` : '';
    const jobs = [];
    for (const m of k.members) {
      if (m === me || !users.has(m)) continue;
      let line;
      if (row.type === 'expense') {
        const share = Number(row.shares?.[m] || 0);
        if (!(share > 0) && row.paidBy !== m) continue;
        line = row.paidBy === m ? `Aap ke naam ${rsTxt(row.amount)} ka kharcha${note}` : `${nameIn(k, row.paidBy)} ne ${rsTxt(row.amount)} diye${note}. Aap ka hissa ${rsTxt(share)}`;
      } else {
        if (row.to !== m && row.from !== m) continue;
        line = row.type === 'loan'
          ? (row.to === m ? `${nameIn(k, row.from)} ne aap ko ${rsTxt(row.amount)} udhaar diye${note}` : `Aap ne ${nameIn(k, row.to)} ko ${rsTxt(row.amount)} udhaar diye${note}`)
          : row.to === m ? `${nameIn(k, row.from)} ne aap ko ${rsTxt(row.amount)} diye${note}` : `Aap ki taraf se ${nameIn(k, row.to)} ko ${rsTxt(row.amount)}${note}`;
      }
      const title = { create: `${k.name}: ${by} ne nayi entry likhi`, update: `${k.name}: ${by} ne entry badli`, delete: `${k.name}: ${by} ne entry hata di` }[action];
      jobs.push({ m, title, body: line });
    }
    await pool(jobs, 10, (j) => push.notify(j.m, { title: j.title, body: j.body, tag: 'entry-' + (row.clientId || row._id), url: '/?khata=' + k._id }));
  } catch (e) { console.error('Group notify nahi hua:', e.message); }
}

app.post('/api/groups', async (req, res, next) => { // naya group: naam + doston ko dawat
  try {
    const name = cleanName(req.body?.name).slice(0, 40);
    if (name.length < 2) return res.status(400).json({ error: 'Group ka naam likho.' });
    if (myKhatas(req.me).filter(isGroup).length >= 100) return res.status(400).json({ error: 'Bohat groups ban gaye.' });
    const id = 'k_g' + crypto.randomBytes(9).toString('hex');
    const k = await store.khatas.create({ _id: id, type: 'group', name, admin: req.me, members: [req.me], pair: 'g:' + id, createdBy: req.me, nicknames: {}, ghosts: [], pending: [] });
    khatas.set(k._id, k);
    const invited = [];
    for (const uid of (Array.isArray(req.body?.invite) ? req.body.invite : []).slice(0, GROUP_MAX)) {
      if (!users.has(uid) || uid === req.me || !isFriend(req.me, uid)) continue;
      await store.invites.create({ from: req.me, to: uid, status: 'pending', group: k._id });
      push.notify(uid, { title: 'Group ki dawat', body: `${nameOf(req.me)} ne aap ko "${name}" group mein bulaya hai.`, tag: 'ginv-' + k._id, url: '/?requests=1' }).catch(() => {});
      invited.push(uid);
    }
    broadcast('khatas', { at: Date.now() }, [req.me, ...invited]);
    res.status(201).json({ khata: khataView(k, req.me), invited: invited.length });
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/invite', async (req, res, next) => { // admin: doston ko bulao
  try {
    const k = groupOr404(req, res, true); if (!k) return;
    let n = 0;
    for (const uid of (Array.isArray(req.body?.invite) ? req.body.invite : []).slice(0, GROUP_MAX)) {
      if (!users.has(uid) || k.members.includes(uid) || !isFriend(req.me, uid)) continue;
      if ((await store.invites.all({ to: uid, group: k._id, status: 'pending' })).length) continue;
      if (k.members.length + n >= GROUP_MAX) break;
      await store.invites.create({ from: req.me, to: uid, status: 'pending', group: k._id });
      push.notify(uid, { title: 'Group ki dawat', body: `${nameOf(req.me)} ne aap ko "${k.name}" group mein bulaya hai.`, tag: 'ginv-' + k._id, url: '/?requests=1' }).catch(() => {});
      broadcast('khatas', { at: Date.now() }, uid);
      n++;
    }
    res.json({ invited: n });
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/ghost', async (req, res, next) => { // admin: sirf naam se (jo app par nahi)
  try {
    const k = groupOr404(req, res, true); if (!k) return;
    const name = cleanName(req.body?.name).slice(0, 30);
    if (name.length < 2) return res.status(400).json({ error: 'Naam likho.' });
    if (k.members.length >= GROUP_MAX) return res.status(400).json({ error: `Group mein ${GROUP_MAX} se zyada log nahi.` });
    const g = { id: 'g_' + crypto.randomBytes(6).toString('hex'), name };
    const u = await saveK(k, { members: [...k.members, g.id], ghosts: [...(k.ghosts || []), g] });
    tellK(u);
    res.json(khataView(u, req.me));
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/link', (req, res) => { // group ka link / QR (7 din). Kholne wala admin ki manzoori ke baad aata hai.
  const k = groupOr404(req, res); if (!k) return;
  const ghost = req.body?.ghost && ghostOf(k, req.body.ghost) && !ghostOf(k, req.body.ghost).claimedBy ? req.body.ghost : null;
  if (ghost && k.admin !== req.me) return res.status(403).json({ error: 'Sirf admin.' });
  const code = ghost ? makeCode('c', `${k._id}-${ghost}`, 7 * 86400) : makeCode('j', k._id, 7 * 86400);
  res.json({ code, url: `${baseUrl(req)}/?k=${encodeURIComponent(code)}` });
});
function readGroupCode(code) {
  const kind = String(code || '').slice(0, 1);
  if (!['j', 'c'].includes(kind)) return { error: 'Yeh code sahi nahi.' };
  const c = readCode(code, kind);
  if (c.error) return c;
  const [gid, ghost] = c.id.split('-');
  const k = khatas.get(gid);
  if (!isGroup(k)) return { error: 'Yeh group ab nahi raha.' };
  if (ghost && (!ghostOf(k, ghost) || ghostOf(k, ghost).claimedBy || !k.members.includes(ghost))) return { error: 'Yeh link istemal ho chuka hai.' };
  return { k, ghost: ghost || null };
}
app.post('/api/groups/join/info', (req, res) => {
  const c = readGroupCode(req.body?.code);
  if (c.error) return res.status(400).json({ error: c.error });
  res.json({ group: { id: c.k._id, name: c.k.name, count: c.k.members.length, admin: nameIn(c.k, c.k.admin) }, ghost: c.ghost ? ghostOf(c.k, c.ghost).name : null, member: c.k.members.includes(req.me), pending: (c.k.pending || []).some((p) => p.id === req.me) });
});
app.post('/api/groups/join', async (req, res, next) => {
  try {
    if (tooMany(req.me)) return res.status(429).json({ error: 'Thori der baad.' });
    const c = readGroupCode(req.body?.code);
    if (c.error) return res.status(400).json({ error: c.error });
    let k = c.k;
    if (k.members.includes(req.me)) return res.json({ khata: khataView(k, req.me), member: true });
    if (c.ghost) { // admin ne is naam ke liye link bheja: seedha us ki jagah
      k = await replaceMember(k, c.ghost, req.me);
      tellK(k);
      push.notify(k.admin, { title: k.name, body: `${nameOf(req.me)} group mein aa gaya (${ghostOf(k, c.ghost)?.name} ki jagah).`, tag: 'gjoin-' + k._id, url: '/?khata=' + k._id }).catch(() => {});
      return res.json({ khata: khataView(k, req.me), member: true });
    }
    if (k.members.length >= GROUP_MAX) return res.status(400).json({ error: 'Group bhar gaya hai.' });
    if ((k.pending || []).length >= 100) return res.status(429).json({ error: 'Is group mein bohat darkhwastein pari hain. Admin se kaho.' });
    if (!(k.pending || []).some((p) => p.id === req.me)) k = await saveK(k, { pending: [...(k.pending || []), { id: req.me, at: new Date().toISOString() }] });
    tellK(k);
    push.notify(k.admin, { title: `${k.name}: join ki darkhwast`, body: `${nameOf(req.me)} (@${users.get(req.me)?.username}) group mein aana chahta hai.`, tag: 'gpend-' + k._id, url: '/?khata=' + k._id }).catch(() => {});
    res.json({ pending: true, group: { id: k._id, name: k.name } });
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/pending/:uid/:act', async (req, res, next) => { // admin: haan / nahi. Haan mein kisi naam (ghost) ki jagah bhi de sakta hai.
  try {
    let k = groupOr404(req, res, true); if (!k) return;
    const p = (k.pending || []).find((x) => x.id === req.params.uid);
    if (!p) return res.status(404).json({ error: 'Darkhwast nahi mili.' });
    if (req.params.act === 'approve') {
      const ghost = req.body?.ghost;
      if (ghost) {
        if (!ghostOf(k, ghost) || ghostOf(k, ghost).claimedBy || !k.members.includes(ghost)) return res.status(400).json({ error: 'Yeh naam group mein nahi.' });
        k = await replaceMember(k, ghost, p.id);
      } else {
        if (k.members.length >= GROUP_MAX) return res.status(400).json({ error: 'Group bhar gaya hai.' });
        k = await saveK(k, { members: [...k.members, p.id], pending: k.pending.filter((x) => x.id !== p.id) });
      }
      push.notify(p.id, { title: k.name, body: 'Aap group mein shamil ho gaye.', tag: 'gok-' + k._id, url: '/?khata=' + k._id }).catch(() => {});
    } else k = await saveK(k, { pending: k.pending.filter((x) => x.id !== p.id) });
    tellK(k); broadcast('khatas', { at: Date.now() }, p.id);
    res.json(khataView(k, req.me));
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/remove/:uid', async (req, res, next) => { // admin: kisi ko nikalo (hisaab barabar ho to)
  try {
    const k = groupOr404(req, res, true); if (!k) return;
    const uid = req.params.uid;
    if (!k.members.includes(uid) || uid === req.me) return res.status(400).json({ error: 'Yeh banda nahi nikal sakta.' });
    if (!(await memberBalanced(k, uid))) return res.status(400).json({ error: `${nameIn(k, uid)} ka hisaab abhi baqi hai. Pehle barabar karo, phir nikalo.` });
    const u = await saveK(k, { members: k.members.filter((m) => m !== uid) });
    tellK(k);
    res.json(khataView(u, req.me));
  } catch (e) { next(e); }
});
app.post('/api/groups/:id/leave', async (req, res, next) => {
  try {
    const k = groupOr404(req, res); if (!k) return;
    if (!(await memberBalanced(k, req.me))) return res.status(400).json({ error: 'Aap ka hisaab abhi baqi hai. Pehle barabar karo, phir group chhoro.' });
    const members = k.members.filter((m) => m !== req.me);
    const admin = k.admin === req.me ? members.find((m) => users.has(m)) || null : k.admin;
    await saveK(k, { members, admin });
    tellK(k); broadcast('khatas', { at: Date.now() }, req.me);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.put('/api/groups/:id', async (req, res, next) => { // admin: naam badlo
  try {
    const k = groupOr404(req, res, true); if (!k) return;
    const name = cleanName(req.body?.name).slice(0, 40);
    if (name.length < 2) return res.status(400).json({ error: 'Group ka naam likho.' });
    const u = await saveK(k, { name });
    tellK(u);
    res.json(khataView(u, req.me));
  } catch (e) { next(e); }
});

// Dost ka naam sirf mere liye (nickname)
app.put('/api/khatas/:id/nickname', async (req, res, next) => {
  try {
    const k = khatas.get(req.params.id);
    if (!inKhata(k, req.me)) return res.status(404).json({ error: 'Khata nahi mila.' });
    const nick = cleanName(req.body?.nickname).slice(0, 30);
    const nicknames = { ...(k.nicknames || {}) };
    if (nick) nicknames[req.me] = nick; else delete nicknames[req.me];
    const updated = await store.khatas.update(k._id, { nicknames });
    khatas.set(k._id, updated);
    broadcast('khatas', { at: Date.now() }, req.me);
    res.json(khataView(updated, req.me));
  } catch (e) { next(e); }
});

// AI (bol kar likho) abhi sirf Aizaz-Abdullah ke liye; Bazario (payout) un ke aur jin ko Aizaz ijazat de
app.use(['/api/ai', '/api/me/hook'], (req, res, next) => {
  if (isMember(req.me) || (req.baseUrl === '/api/me/hook' && canPayout(req.me))) return next();
  if (req.method === 'POST' && req.baseUrl === '/api/ai' && req.path === '/coach') return next(); // Money Manager sab ke liye (hafte mein ek dafa)
  if (req.method === 'GET' && req.baseUrl === '/api/ai' && req.path === '/status') return res.json({ enabled: false });
  if (req.method === 'GET' && req.baseUrl === '/api/me/hook') return res.json({ active: false });
  return res.status(403).json({ error: 'Yeh hissa aap ke account ke liye nahi.' });
});

/* ---------------- real-time (Server-Sent Events) ---------------- */
const streams = new Map(); // userId -> Set(res): bhejna sirf un ko, sab connections par loop nahi
function broadcast(event, data, onlyUser) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const to = Array.isArray(onlyUser) ? onlyUser : onlyUser ? [onlyUser] : [];
  for (const id of new Set(to)) for (const r of streams.get(id) || []) send(r, msg);
}
// Band ho chuke connection par likhna server gira deta tha (write after end): pehle dekho
function send(r, msg) { if (r.writableEnded || r.destroyed) return; try { r.write(msg); } catch { /* connection ja chuka */ } }
// Dil ki dharkan (heartbeat): har 20 second ek chhota "ping" event. Phone isay na sune to samajh jata hai
// connection mar chuka (mobile net badla, phone so gaya) aur khud naya jor leta hai. Pehle sirf comment tha,
// jo app tak pohanchta hi nahi, is liye mara hua connection "live" lagta rehta aur cheezein update nahi hoti thin.
setInterval(() => { for (const set of streams.values()) for (const r of set) send(r, 'event: ping\ndata: 1\n\n'); }, 20000).unref(); // sab ke liye ek hi timer
// Live stream ka ticket: 10 minute ka, sirf stream ke liye (asal login token URL / logs mein na jaye)
const ticketSig = (id, exp, sid = '-') => crypto.createHmac('sha256', SECRET).update(`stream:${id}:${keyOfUser(users.get(id) || {})}:${exp}:${sid}`).digest('hex');
app.post('/api/stream/ticket', (req, res) => { const exp = Math.floor(Date.now() / 1000) + 600; const sid = req.sid || '-'; res.json({ ticket: `${req.me}.${exp}.${sid}.${ticketSig(req.me, exp, sid)}` }); });
app.get('/api/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write(`retry: 3000\nevent: hello\ndata: {}\n\n`);
  let set = streams.get(req.me);
  if (!set) streams.set(req.me, (set = new Set()));
  // Ek bande ke zyada se zyada 8 khule connection (purana band)
  if (set.size >= 8) { const old = set.values().next().value; set.delete(old); old.end(); }
  res.sid = req.sid; // device hataya to sirf us ka connection band
  set.add(res);
  req.on('close', () => { set.delete(res); if (!set.size && streams.get(req.me) === set) streams.delete(req.me); });
});

/* ---------------- Mera Hisaab (sirf apna) ---------------- */
// Doosre bande ko is ki khabar nahi jati; sirf apne doosre phone ko "change" (taake wahan bhi update ho)
// Aizaz kis kis ko Business payout ka option de (username se)
const savePayoutAllow = async () => { const value = [...payoutAllow]; const old = await store.meta.get('payout:allow'); if (old) await store.meta.update('payout:allow', { value }); else await store.meta.create({ _id: 'payout:allow', value }); };
const ownerOnly = (req, res, next) => (req.me === OWNER ? next() : res.status(403).json({ error: 'Yeh sirf app ke maalik ke liye hai.' }));
app.get('/api/payout-access', ownerOnly, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ list: [...payoutAllow].map((id) => { const u = users.get(id); return { id, name: u?.name || '?', username: u?.username || null }; }) });
});
// Likhte hi naam aate jayen: pehle apne khaton wale dost, phir (2+ harf par) baqi usernames
app.get('/api/payout-access/search', ownerOnly, (req, res) => {
  const q = normUser(req.query.q).slice(0, 24);
  if (!q) return res.json({ list: [] });
  const skip = (id) => id === req.me || canPayout(id) || users.get(id)?.deleted;
  const pick = (u, friend) => ({ id: u._id, name: u.name || '?', username: u.username || null, friend });
  const hit = (u) => (u.username || '').startsWith(q) || String(u.name || '').toLowerCase().split(/\s+/).some((w) => w.startsWith(q));
  const out = [];
  const seen = new Set();
  for (const k of khatas.of(req.me)) for (const m of k.members || []) {
    const u = users.get(m);
    if (!u || seen.has(m) || skip(m) || !u.username || !hit(u)) continue;
    seen.add(m); out.push(pick(u, true));
  }
  if (q.length >= 2) {
    for (const [name, id] of users.byName) {
      if (out.length >= 8) break;
      if (!name.startsWith(q) || seen.has(id) || skip(id)) continue;
      seen.add(id); out.push(pick(users.get(id), false));
    }
  }
  res.set('Cache-Control', 'no-store').json({ list: out.slice(0, 8) });
});
app.post('/api/payout-access', ownerOnly, async (req, res, next) => {
  try {
    const u = byUsername(normUser(req.body?.username));
    if (!u || u.deleted) return res.status(404).json({ error: 'Is username ka koi account nahi mila.' });
    if (canPayout(u._id)) return res.status(409).json({ error: 'Is ke paas pehle se option hai.' });
    if (payoutAllow.size >= 200) return res.status(400).json({ error: 'Had poori.' });
    payoutAllow.add(u._id); await savePayoutAllow();
    broadcast('account', { at: Date.now() }, u._id);
    res.json({ ok: true, user: { id: u._id, name: u.name, username: u.username } });
  } catch (e) { next(e); }
});
app.delete('/api/payout-access/:id', ownerOnly, async (req, res, next) => {
  try { payoutAllow.delete(req.params.id); await savePayoutAllow(); res.json({ ok: true }); } catch (e) { next(e); }
});
hookAdminRoutes(app, store); // /api/me/hook pehle, warna /api/me/:col use pakad leta hai
personalRoutes(app, store, (me) => broadcast('mine', { at: Date.now() }, me), (req, res, body) => sendTagged(req, res, body), { overQuota: (me) => overQuota(me, 'write', 3000), userErr });

/* ---------------- AI: bol kar / likh kar entry ---------------- */
// AI sirf form bharne ki tajweez deta hai. Yahan se kuch save nahi hota.
app.get('/api/ai/status', (_req, res) => res.json({ enabled: ai.enabled }));
// Live currency rate (USDT: Binance P2P bechne ka rate)
const liveRates = process.env.RATES_FAKE // sirf local test ke liye
  ? { get: async () => ({ rates: JSON.parse(process.env.RATES_FAKE), sources: { USDT: 'Binance P2P' }, at: Date.now() }) }
  : createRates();
app.get('/api/rates', async (_req, res, next) => { try { res.set('Cache-Control', 'private, max-age=60'); res.json(await liveRates.get()); } catch (e) { next(e); } }); // 1 minute phone khud yaad rakhe
app.post('/api/ai/parse', async (req, res, next) => {
  try {
    // Bol kar likhna: abhi sab ke liye band (Gemini ka kharcha). AI_VOICE=on se khulta hai.
    if (process.env.AI_VOICE !== 'on') return res.status(503).json({ error: 'Bol kar likhna jald aa raha hai. Abhi haath se likho.', soon: true });
    const { audio, mime, text, today } = req.body || {};
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? today : new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
    const k = khatas.get(req.body?.khataId || LEGACY_K);
    if (!inKhata(k, req.me)) return res.status(403).json({ error: 'Yeh khata aap ka nahi.' });
    if (isGroup(k)) return res.status(400).json({ error: 'Group mein bol kar likhna abhi nahi. Haath se likho.' });
    const otherId = other(req.me, k.members);
    const names = { [req.me]: nameOf(req.me), [otherId]: nameOf(otherId) };
    res.json(await ai.parse({ me: req.me, otherId, names, audio, mime, text, today: day }));
  } catch (e) { e.status = e.status || 500; next(e); }
});


// Money Manager: hafte mein ek dafa AI ka mashwara. Jawab database mein (us hafte ke liye) yaad: dobara mangne par AI nahi chalta.
// Had: har bande ka hafte mein 1 + 1 (dobara banao), aur poori app ka roz AI_COACH_DAILY (warna 300).
let coachDay = { d: '', n: 0 };
app.post('/api/ai/coach', async (req, res, next) => {
  try {
    if (process.env.AI_COACH === 'off' || !ai.enabled) return res.status(503).json({ error: 'AI mashwara abhi band hai.' });
    const week = String(req.body?.week || '');
    if (!isDay(week) || new Date(week + 'T00:00:00Z').getUTCDay() !== 1) return res.status(400).json({ error: 'Hafta sahi nahi.' }); // hafta hamesha Peer se (har din naya "hafta" bana kar AI baar baar na chale)
    const t = pkNow();
    if (week > t.date || daysApart(week, t.date) > 7) return res.status(400).json({ error: 'Sirf is hafte ka.' });
    const key = `coach:${req.me}:${week}`;
    const old = await store.meta.get(key);
    const again = !!req.body?.again;
    if (old?.value && (!again || old.value.n >= 2)) return res.json({ ...old.value.note, week, cached: true, canAgain: (old.value.n || 1) < 2 });
    const facts = req.body?.facts;
    if (!facts || typeof facts !== 'object' || JSON.stringify(facts).length > 8000) return res.status(400).json({ error: 'Data sahi nahi.' });
    if (coachDay.d !== t.date) coachDay = { d: t.date, n: 0 };
    if (++coachDay.n > Number(process.env.AI_COACH_DAILY || 300)) return res.status(429).json({ error: 'Aaj AI bohat masroof hai. Kal dobara.' });
    const note = await ai.coach(facts);
    const n = (old?.value?.n || 0) + 1;
    if (old) await store.meta.update(key, { value: { note, n } }); else await store.meta.create({ _id: key, value: { note, n } }).catch(() => {});
    res.json({ ...note, week, cached: false, canAgain: n < 2 });
  } catch (e) { e.status = e.status || 500; next(e); }
});
const daysApart = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/* ---------------- push ---------------- */
app.get('/api/push/key', (_req, res) => res.json({ publicKey: push.publicKey }));
app.post('/api/push/subscribe', async (req, res, next) => {
  try { await push.subscribe(req.me, req.body?.subscription, String(req.get('user-agent') || '').slice(0, 160)); res.json({ ok: true }); }
  catch (e) { next(e); }
});
app.post('/api/push/unsubscribe', async (req, res, next) => {
  try { await push.unsubscribe(String(req.body?.endpoint || ''), req.me); res.json({ ok: true }); } catch (e) { next(e); }
});
app.post('/api/push/test', async (req, res, next) => {
  try {
    const n = await push.notify(req.me, { title: 'Dosti Khata', body: 'Notifications chal rahi hain.', tag: 'test', url: '/' });
    res.json({ sent: n });
  } catch (e) { next(e); }
});

// Nayi entry / tabdeeli par doosre ko batao
async function tellOther(row, action, me, act, sum) {
  try {
    const k = khatas.get(kOf(row));
    if (!k) return;
    if (isGroup(k)) return tellGroup(k, row, action, me);
    const IDS = k.members; // is khate ke dono log
    const to = other(me, IDS);
    const by = nameOf(me);
    // Apna (sirf ek ka) kharcha: doosre ko na batao, jab tak pehle ya ab hissa na ho
    if (act && row.type === 'expense' && !shareOf(act.before, IDS) && !shareOf(act.after, IDS)) return;
    let line;
    if (row.type === 'expense') {
      const debtor = other(row.paidBy, IDS);
      const owed = Number(row.shares?.[debtor] || 0);
      if (owed <= 0 && action === 'create') return; // apna kharcha, doosre ka kaam nahi
      line = row.paidBy === to ? `Aap ne ${nameOf(debtor)} ke liye ${rsTxt(owed)} diye` : `${nameOf(row.paidBy)} ne aap ke liye ${rsTxt(owed)} diye`;
    } else {
      const verb = row.type === 'loan' ? 'qarz diya' : 'bheje';
      line = row.from === to ? `Aap ne ${nameOf(row.to)} ko ${rsTxt(row.amount)} ${verb}` : `${nameOf(row.from)} ne aap ko ${rsTxt(row.amount)} ${verb}`;
    }
    if (row.note) line += `: ${row.note}`;
    if (action === 'update' && act?.changes?.length) line = `${row.note || 'Entry'}: ${changeText(act.changes, to)}`;
    if (action === 'delete') line = `${row.note || 'Entry'} (${rsTxt(shareOf(snapshot(row), IDS))}) hata di`;
    const ledger = { balance: (sum?.kind === 'pair' ? sum : await refreshBalance(k)).balance };
    const title = { create: `${by} ne nayi entry likhi`, update: `${by} ne entry badli`, delete: `${by} ne entry delete ki` }[action];
    await push.notify(to, { title, body: `${line}. ${balanceLine(ledger.balance, to)}`, tag: 'entry-' + (row.clientId || row._id), url: '/?khata=' + k._id });
  } catch (e) { console.error('Notify nahi hua:', e.message); }
}
const idsOfRow = (row) => khatas.get(kOf(row))?.members || IDS;
async function logActivity(action, before, after, me) {
  const b = snapshot(before), a = snapshot(after);
  const row = after || before;
  const key = String(row.clientId || row._id);
  const changes = action === 'update' ? diff(b, a, idsOfRow(row)) : [];
  if (action === 'update' && !changes.length) return null; // kuch badla hi nahi
  return store.activity.create({ action, key, by: me, khataId: kOf(row), at: new Date(), before: b, after: a, changes });
}
function changeText(changes, to) {
  const parts = [];
  for (const c of changes) {
    if (c.f === 'share') parts.push(`${rsTxt(c.from)} se ${rsTxt(c.to)}`);
    else if (c.f === 'paidBy' || c.f === 'from') parts.push(`ab ${c.to === to ? 'aap' : nameOf(c.to)} ne diye`);
    else if (c.f === 'note') parts.push(`naam "${c.to}"`);
    else if (c.f === 'when') parts.push('tareekh/time badla');
    else if (c.f === 'shot') parts.push(c.to ? 'screenshot lagaya' : 'screenshot hataya');
  }
  return parts.join(', ');
}
// Jawab ke baad wala kaam (log, hisaab, notification): ghalti ho to server na gire, aur band hote waqt
// (naya deploy) yeh kaam poora ho le. Pehle in mein koi ghalti poore server ko gira sakti thi.
const pending = new Set();
function bg(p) {
  const t = Promise.resolve(p).catch((e) => console.error('Background:', e?.message || e)).finally(() => pending.delete(t));
  pending.add(t);
  return t;
}
async function changed(action, before, after, me) {
  let act = null;
  try { act = await logActivity(action, before, after, me); } catch (e) { console.error('Activity:', e.message); }
  const row = after || before;
  const ids = idsOfRow(row);
  const privateOnly = row?.type === 'expense' && !shareOf(snapshot(before), ids) && !shareOf(snapshot(after), ids);
  broadcast('change', { action, by: me, khataId: kOf(row), at: Date.now() }, privateOnly ? me : ids); // log ke baad; "sirf apna" kharcha sirf apne phones ko
  // Khate ka hisaab dobara bana kar save (notification aur reminders yahi use karte hain)
  let sum = null;
  const k = khatas.get(kOf(row));
  if (k) try { sum = await updateBalance(k, action, before, after); } catch (e) { console.error('Hisaab save nahi hua:', e.message); }
  if (action !== 'update' || act) await tellOther(after || before, action, me, act, sum);
}

// Purana ho raha token naya karo (app khud karti hai)
app.post('/api/token', (req, res) => {
  const u = users.get(req.me);
  const tok = req.get('x-khata-token') || '';
  const left = tokenExp(tok) - Date.now() / 1000;
  res.json({ token: left > 60 * 86400 ? tok : tokenFor(u, req.sid) });
});
app.post('/api/pin', async (req, res, next) => {
  try {
    const u = users.get(req.me);
    if (!u.pinHash) return res.status(400).json({ error: 'Is account ka server PIN nahi hai. App lock Settings se lagao.' });
    const { oldPin, newPin } = req.body || {};
    const key = 'pin:' + req.me;
    if (limited(key)) return res.status(429).json({ error: 'Bohat dafa ghalat. 10 minute baad.' });
    if (!(await pinOkAsync(u, String(oldPin || '').slice(0, 12)))) { fail(key); return res.status(400).json({ error: 'Purana PIN ghalat hai.' }); }
    if (!/^\d{6,8}$/.test(String(newPin || ''))) return res.status(400).json({ error: 'Naya PIN 6 se 8 hindson ka ho.' });
    if (LEAKED_PINS.includes(String(newPin))) return res.status(400).json({ error: 'Yeh PIN nahi chalega. Koi aur rakho.' });
    if (/^(\d)\1+$/.test(String(newPin)) || '0123456789'.includes(String(newPin)) || '9876543210'.includes(String(newPin))) return res.status(400).json({ error: 'Itna aasaan PIN nahi (1111, 1234). Koi aur rakho.' });
    const salt = crypto.randomBytes(16).toString('hex');
    const updated = await store.users.update(u._id, { pinSalt: salt, pinHash: (await scryptA(newPin, salt)).toString('hex') });
    users.set(u._id, updated);
    pinLocked.delete(u._id);
    res.json({ token: tokenFor(updated, req.sid) });
  } catch (e) { next(e); }
});

/* ---------------- entries ---------------- */
// Hamari apni "ghalat data" wali ghalti = 400 (message dikhao). Code ki ghalti = 500 (andar ki baat bahar na jaye).
function userErr(e) { return  (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError || e?.name === 'CastError' || e?.name === 'MongoServerError' ? 500 : 400); }
// Roz ki had (har bande ki): koi khaali accounts bana kar database / screenshots ki jagah na bhar de
const quota = new Map(); setInterval(() => quota.clear(), 24 * 3600e3).unref();
const overQuota = (me, kind, max) => { const k = `${me}:${kind}`; const n = (quota.get(k) || 0) + 1; quota.set(k, n); return n > max; };
const round = (n) => Math.round(Number(n) * 100) / 100;

function clean(body, who, IDS) {
  const type = ['payment', 'loan'].includes(body.type) ? body.type : 'expense';
  const amount = round(body.amount);
  if (!(amount > 0) || amount > 1e9) throw new Error('Raqam sahi likhein.');
  const date = isDay(body.date) ? body.date : pkNow().date;
  if (date > nextDay()) throw new Error('Aage ki tareekh nahi likh sakte.');
  if (date < '2000-01-01') throw new Error('Tareekh sahi likho.');
  const note = String(body.note || '').replace(/[<>]/g, '').slice(0, 120).trim();
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.time || '')) ? body.time : undefined;
  const base = { type, amount, date, time, note };

  if (type !== 'expense') {
    if (!IDS.includes(body.from)) throw new Error('Kis ne paise diye? chunein.');
    return { ...base, category: type, from: body.from, to: other(body.from, IDS), updatedBy: who };
  }

  if (!IDS.includes(body.paidBy)) throw new Error('Kis ne pay kiya? chunein.');
  const debtor = other(body.paidBy, IDS);
  // split: half = aadha-aadha, full = poora doosre ka, self = poora apna (hisaab par asar nahi),
  // custom = doosre ka hissa khud likha
  const split = ['half', 'full', 'self', 'custom'].includes(body.split) ? body.split : 'half';
  let owed;
  if (split === 'half') owed = round(amount / 2);
  else if (split === 'full') owed = amount;
  else if (split === 'self') owed = 0;
  else {
    owed = round(body.owed);
    if (!(owed > 0) || owed > amount) throw new Error('Hissa 0 se zyada aur kul raqam se kam ho.');
  }
  const shares = { [debtor]: owed, [body.paidBy]: round(amount - owed) };
  // Jama ke hisse (50+30+20) sirf tab jab un ka jama asal raqam ke barabar ho
  const parts = Array.isArray(body.parts) && body.parts.length > 1 && body.parts.length <= 20 && body.parts.every((n) => Number(n) > 0)
    && Math.abs(body.parts.reduce((a, b) => a + Number(b), 0) - amount) < 0.01 ? body.parts.map((n) => round(n)) : null;
  const CATS = ['khana', 'chai', 'sauda', 'program', 'petrol', 'kiraya', 'ghar', 'bill', 'salon', 'kapray', 'dawai', 'ticket', 'other'];
  return { ...base, parts, category: CATS.includes(body.category) ? body.category : 'other', paidBy: body.paidBy, split, shares, updatedBy: who };
}

// Screenshot: UploadThing par (token ho to), warna database mein
async function saveShot(dataUrl, who) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Screenshot sahi image nahi hai.');
  const data = Buffer.from(m[2], 'base64');
  if (data.length > 5 * 1024 * 1024) throw new Error('Screenshot bohat bara hai.');
  if (utapi) {
    const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
    const name = `khata-${who}-${Date.now()}.${ext}`;
    const r = await utapi.uploadFiles(new UTFile([data], name, { type: m[1] }));
    if (r.error || !r.data) throw Object.assign(new Error('Screenshot upload nahi hua, thori der baad khud dobara.'), { status: 503 });
    return { fileUrl: r.data.ufsUrl || r.data.url, fileKey: r.data.key, fileId: null };
  }
  const f = await store.files.create({ mime: m[1], size: data.length, data, by: who });
  return { fileId: String(f._id), fileUrl: null, fileKey: null };
}
async function dropShot(row) {
  try {
    if (row.fileKey && utapi) await utapi.deleteFiles(row.fileKey);
    if (row.fileId) await store.files.remove(row.fileId);
  } catch (e) { console.error('Screenshot delete nahi hua:', e.message); }
}
const hasShot = (row) => !!(row.fileId || row.fileKey);

// Kachi entries: hisaab app khud (phone par) banati hai, taake offline bhi chale
// Har bande ko sirf woh jo us ka haq hai: doosre ka "sirf apna" kharcha bilkul nahi,
// aur jo kharcha doosre ne diya us ka poora bill nahi, sirf mera hissa.
function viewFor(row, me) {
  if (!row || row.type !== 'expense' || row.paidBy === me || row.createdBy === me) return row;
  const mine = Number(row.shares?.[me] || 0);
  if (!(mine > 0)) return null;
  const out = { ...row, amount: mine, shares: { [me]: mine, [row.paidBy]: 0 }, split: 'full' };
  delete out.parts; delete out.owed; delete out.people;
  return out;
}
function actFor(a, me) {
  const by = a.after || a.before;
  if (!by || by.type !== 'expense' || a.by === me) return a;
  const before = viewFor(a.before, me), after = viewFor(a.after, me);
  if (!before && !after) return null;
  return { ...a, before, after, changes: (a.changes || []).filter((c) => !['amount', 'split', 'parts'].includes(c.f)) };
}
const ACT_LIMIT = 600; // mere khaton ki aakhri itni tabdeeliyan
function actViews(all, mineK, me) {
  return all.filter((a) => {
    const k = mineK.get(kOf(a));
    return k && (isGroup(k) || a.by === me || shareOf(a.before, k.members) > 0 || shareOf(a.after, k.members) > 0);
  }).map((a) => (isGroup(mineK.get(kOf(a))) ? a : actFor(a, me))).filter(Boolean).map((a) => ({ ...a, khataId: kOf(a) }));
}
function requestsView(inc, out) {
  return {
    incoming: inc.filter((i) => !i.group || isGroup(khatas.get(i.group))).map((i) => ({ id: String(i._id), from: publicUser(i.from), at: i.createdAt, ...(i.group ? { group: { id: i.group, name: khatas.get(i.group).name, count: khatas.get(i.group).members.length } } : {}) })),
    outgoing: out.filter((i) => !i.group).map((i) => ({ id: String(i._id), to: publicUser(i.to), at: i.createdAt })),
  };
}

// "Sirf jo badla": phone batata hai pichli dafa kab liya (since) aur kaun se khate us ke paas hain (known).
// Server sirf badli entries + mitai hui entries ki parchiyan bhejta hai. Naye khate (ya bohat purana phone) = poora.
// (Har dafa saara data bhejna: 3 saal baad har bande ki hazaron entries, har dafa. Yeh nahi chalega.)
const SYNC_LAG = 5000; // thora peeche se: is waqt likhi ja rahi cheez bhi agli dafa zaroor aaye (dobara aaye to phone jod leta hai)
app.post('/api/sync', async (req, res, next) => {
  try {
    const me = req.me, start = Date.now();
    const since = Number(req.body?.since) || 0;
    const known = new Set(Array.isArray(req.body?.known) ? req.body.known.slice(0, 5000).map(String) : []);
    const ks = myKhatas(me);
    const mineK = new Map(ks.map((k) => [k._id, k]));
    const kids = ks.map((k) => k._id);
    const full = !since || since > start || start - since > SYNC_MAX_AGE;
    const fresh = full ? kids : kids.filter((id) => !known.has(id));
    const old = full ? [] : kids.filter((id) => known.has(id));
    const [freshRows, changedRows, gone, actFresh, actNew, inc, out] = await Promise.all([
      store.entries.inKhatas(fresh), store.entries.inKhatasSince(old, since), store.gone.since(old, since),
      store.activity.recentIn(fresh, ACT_LIMIT), store.activity.inSince(old, since, ACT_LIMIT),
      store.invites.all({ to: me, status: 'pending' }), store.invites.all({ from: me, status: 'pending' }),
    ]);
    const goneKeys = gone.map((g) => g.key);
    const rows = [];
    for (const r of [...freshRows, ...changedRows]) {
      const k = mineK.get(kOf(r));
      if (!k) continue;
      const v = isGroup(k) ? r : viewFor(r, me);
      if (v) rows.push({ ...v, khataId: kOf(r) });
      else goneKeys.push(String(r._id)); // ab mujhe dikhni nahi chahiye (masalan "sirf apna" ban gayi)
    }
    const activity = actViews([...actFresh, ...actNew], mineK, me).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, ACT_LIMIT);
    // Khaton ki list / requests na badli hon to dobara na bhejo (har 45 second wali check mein yahi sab se bari cheez thi)
    const meta = { people: publicPeople(), khatas: ks.map((k) => khataView(k, me)), requests: requestsView(inc, out) };
    const kv = crypto.createHash('sha1').update(JSON.stringify(meta)).digest('base64url').slice(0, 16);
    res.set('Cache-Control', 'no-store').json({
      me, ...(req.body?.kv === kv && !full ? {} : meta), kv,
      full, fresh: full ? kids : fresh, rows, gone: goneKeys, activity, cursor: start - SYNC_LAG,
    });
  } catch (e) { next(e); }
});
// Wohi data dobara mangwaya (kuch nahi badla) to sirf "304: wohi hai" — poora data dobara net par nahi jata
function sendTagged(req, res, body) {
  const json = JSON.stringify(body);
  const v = crypto.createHash('sha1').update(json).digest('base64url');
  // Cloudflare (Render ke aage) compress karte waqt strong ETag ko W/"..." bana deta hai ya hata deta hai:
  // is liye apna header bhi bhejo, aur W/ aur quotes ke bina milao
  res.set({ 'Cache-Control': 'no-store', ETag: `W/"${v}"`, 'X-Khata-Ver': v, 'Content-Type': 'application/json; charset=utf-8' });
  const sent = [req.get('x-khata-ver'), ...String(req.get('if-none-match') || '').split(',')].map((x) => String(x || '').trim().replace(/^W\//, '').replace(/"/g, ''));
  if (sent.includes(v)) return res.status(304).end();
  res.send(json);
}
app.get('/api/entries', async (req, res, next) => {
  try {
    const ks = myKhatas(req.me);
    const mineK = new Map(ks.map((k) => [k._id, k]));
    const kids = ks.map((k) => k._id);
    // Sirf mere khaton ki entries aur log (pehle poori app ki har entry parh kar filter hoti thi)
    const [rows, all, inc, out] = await Promise.all([
      store.entries.inKhatas(kids), store.activity.recentIn(kids, ACT_LIMIT),
      store.invites.all({ to: req.me, status: 'pending' }), store.invites.all({ from: req.me, status: 'pending' }),
    ]);
    const mine = rows.filter((r) => mineK.has(kOf(r))).map((r) => (isGroup(mineK.get(kOf(r))) ? r : viewFor(r, req.me))).filter(Boolean).map((r) => ({ ...r, khataId: kOf(r) }));
    const activity = actViews(all, mineK, req.me);
    sendTagged(req, res, { me: req.me, people: publicPeople(), khatas: ks.map((k) => khataView(k, req.me)), requests: requestsView(inc, out), rows: mine, activity });
  }
  catch (e) { next(e); }
});

app.post('/api/entries', async (req, res, next) => {
  try {
    // Offline se dobara aayi hui entry do dafa na bane
    const clientId = /^[\w-]{8,64}$/.test(String(req.body.clientId || '')) ? req.body.clientId : undefined;
    const k = khatas.get(String(req.body.khataId || LEGACY_K));
    if (!inKhata(k, req.me)) return res.status(403).json({ error: 'Yeh khata aap ka nahi.' });
    if (overQuota(req.me, 'write', 3000)) return res.status(429).json({ error: 'Aaj bohat entries ho gayi. Kal dobara.' });
    if (req.body.screenshot && overQuota(req.me, 'shot', 40)) return res.status(429).json({ error: 'Aaj bohat screenshots lag gaye. Kal dobara.' });
    const data = { ...(isGroup(k) ? cleanGroup(req.body, req.me, k) : clean(req.body, req.me, k.members)), khataId: k._id };
    if (clientId) {
      const dup = await store.entries.find({ clientId });
      if (dup) {
        // Pehle wali koshish server tak pohanch gayi thi (jawab raste mein kho gaya).
        // Ab jo naya data aaya hai woh "tabdeeli" ke taur par lagao, taake kuch na khoye.
        if ((dup.createdBy && dup.createdBy !== req.me) || kOf(dup) !== k._id) return res.status(409).json({ error: 'Dobara koshish karein.' });
        data.khataId = dup.khataId; // purani entry par khataId na ho to waisa hi rahe
        const updated = await store.entries.update(String(dup._id), keepConfirm(dup, data, req.me));
        res.status(200).json(updated);
        bg(changed('update', dup, updated, req.me));
        return;
      }
    }
    if (data.type !== 'expense' && req.body.screenshot) Object.assign(data, await saveShot(req.body.screenshot, req.me));
    if (data.type !== 'expense' && data.to === req.me) Object.assign(data, { confirmedAt: new Date().toISOString(), confirmedBy: req.me }); // lene wale ne khud likha: tasdeeq ki zaroorat nahi
    const row = await store.entries.create({ ...data, clientId, createdBy: req.me });
    res.status(201).json(isGroup(k) ? row : viewFor(row, req.me));
    bg(changed('create', null, row, req.me));
  } catch (e) { e.status = e.status || userErr(e); next(e); }
});

// Raqam ya bhejne wala badla to "mil gaye" ki tasdeeq dobara chahiye.
// Lekin jis ko paise mile (to) wohi khud likh / badal raha ho to tasdeeq usi waqt (apne aap se "mil gaye?" nahi poochna).
function keepConfirm(row, data, who) {
  if (data.type !== 'expense' && who && data.to === who) {
    if (!row.confirmedAt || row.confirmedBy !== who) { data.confirmedAt = new Date().toISOString(); data.confirmedBy = who; }
    return data;
  }
  if (row.confirmedAt && (Number(data.amount) !== Number(row.amount) || data.from !== row.from || data.to !== row.to || data.type !== row.type)) {
    data.confirmedAt = null; data.confirmedBy = null;
  }
  return data;
}

// Entry id ya clientId dono se mil jaye
async function findEntry(key) {
  if (/^[a-f0-9]{24}$/.test(key)) {
    const r = await store.entries.get(key);
    if (r) return r;
  }
  return store.entries.find({ clientId: key });
}
async function ownEntry(req, res) {
  const row = await findEntry(req.params.id);
  const k = row && khatas.get(kOf(row));
  if (!row || !inKhata(k, req.me)) { res.status(404).json({ error: 'Entry nahi mili.' }); return null; }
  // Group: jis par asar ho (hissa / diya / mila) ya admin, ghalat entry delete kar sakta hai. Badalna sirf likhne wala.
  const party = isGroup(k) && (k.admin === req.me || [row.paidBy, row.from, row.to, ...Object.keys(row.shares || {})].includes(req.me));
  if (row.createdBy && row.createdBy !== req.me && !(req.method === 'DELETE' && party)) {
    const n = nameOf(row.createdBy);
    res.status(403).json({ error: `Ye entry ${n} ne likhi hai, sirf wohi badal sakta hai.` });
    return null;
  }
  return row;
}

app.put('/api/entries/:id', async (req, res, next) => {
  try {
    const row = await ownEntry(req, res);
    if (!row) return;
    const k = khatas.get(kOf(row));
    if (!inKhata(k, req.me)) return res.status(403).json({ error: 'Yeh khata aap ka nahi.' });
    if (overQuota(req.me, 'write', 3000)) return res.status(429).json({ error: 'Aaj bohat tabdeeliyan ho gayi. Kal dobara.' });
    if (req.body.screenshot && overQuota(req.me, 'shot', 40)) return res.status(429).json({ error: 'Aaj bohat screenshots lag gaye. Kal dobara.' });
    const data = keepConfirm(row, isGroup(k) ? cleanGroup(req.body, req.me, k, row) : clean(req.body, req.me, k.members), req.me);
    if (req.body.screenshot && data.type !== 'expense') {
      Object.assign(data, await saveShot(req.body.screenshot, req.me));
      if (hasShot(row)) await dropShot(row);
    } else if ((req.body.removeScreenshot || data.type === 'expense') && hasShot(row)) {
      await dropShot(row);
      Object.assign(data, { fileId: null, fileUrl: null, fileKey: null });
    }
    const updated = await store.entries.update(String(row._id), data);
    res.json(isGroup(k) ? updated : viewFor(updated, req.me));
    bg(changed('update', row, updated, req.me));
  } catch (e) { e.status = e.status || userErr(e); next(e); }
});

// Paise lene wala tasdeeq kare: "haan, mil gaye"
app.post('/api/entries/:id/confirm', async (req, res, next) => {
  try {
    const row = await findEntry(req.params.id);
    if (!row || !inKhata(khatas.get(kOf(row)), req.me)) return res.status(404).json({ error: 'Entry nahi mili.' });
    if (row.type === 'expense' || row.to !== req.me) return res.status(403).json({ error: 'Sirf paise lene wala tasdeeq kar sakta hai.' });
    if (row.confirmedAt) return res.json(row);
    const updated = await store.entries.update(String(row._id), { confirmedAt: new Date().toISOString(), confirmedBy: req.me });
    res.json(updated);
    let act = null;
    try { act = await store.activity.create({ action: 'confirm', key: String(row.clientId || row._id), by: req.me, khataId: kOf(row), at: new Date(), before: snapshot(row), after: snapshot(updated), changes: [] }); } catch {}
    broadcast('change', { action: 'confirm', by: req.me, khataId: kOf(row), at: Date.now() }, idsOfRow(row));
    const kk = khatas.get(kOf(row)); // hisaab nahi badla: sirf save wale hisaab ka waqt aage (dobara poora na banana pare)
    if (kk) updateBalance(kk, 'update', row, updated).catch(() => {});
    const what = row.type === 'loan' ? 'qarz' : 'paise';
    push.notify(row.from, { title: `${nameOf(req.me)} ne tasdeeq ki`, body: `${rsTxt(row.amount)} ${what} mil gaye${row.note ? ` (${row.note})` : ''}. ✓`, tag: 'confirm-' + (row.clientId || row._id), url: '/' }).catch(() => {});
  } catch (e) { next(e); }
});

app.delete('/api/entries/:id', async (req, res, next) => {
  try {
    const row = await ownEntry(req, res);
    if (!row) return;
    await store.entries.remove(String(row._id));
    // Parchi: doosre phones ko "yeh entry mit gayi" sirf badli cheezon (sync) mein bhi pata chale
    await store.gone.add([{ scope: kOf(row), col: 'entries', key: String(row._id), cid: row.clientId || '' }]);
    if (hasShot(row)) await dropShot(row);
    res.json({ ok: true });
    bg(changed('delete', row, null, req.me));
  } catch (e) { next(e); }
});

app.get('/api/files/:id', async (req, res, next) => {
  try {
    if (!/^[\w-]{1,64}$/.test(req.params.id)) return res.status(404).end();
    const owner = await store.entries.find({ fileId: req.params.id }); // pehle haq (chhota, index), phir bhari file
    if (!owner || !inKhata(khatas.get(kOf(owner)), req.me)) return res.status(404).end();
    const f = await store.files.get(req.params.id);
    if (!f) return res.status(404).end();
    const buf = Buffer.isBuffer(f.data) ? f.data : f.data?.buffer ? Buffer.from(f.data.buffer) : Buffer.from(String(f.data), 'base64');
    res.set('Content-Type', /^image\/(jpeg|png|webp)$/.test(f.mime) ? f.mime : 'application/octet-stream').set('Cache-Control', 'private, max-age=31536000, immutable').set('Vary', 'x-khata-token').send(buf);
  } catch (e) { next(e); }
});

/* ---------------- frontend ---------------- */
const dist = path.resolve(__dirname, '../dist');
// Service worker aur manifest hamesha taaza (taake update foran mile)
app.get(['/sw.js', '/manifest.webmanifest'], (req, res) => {
  res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, req.path));
});
app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '365d', immutable: true }));
app.use(express.static(dist, { index: false, maxAge: '1h' }));
app.get(/^(?!\/api).*/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));

app.use((err, req, res, _next) => {
  const status = err.type === 'entity.too.large' ? 413 : err.type === 'entity.parse.failed' ? 400 : err.status || 500;
  if (status >= 500) console.error('Server ghalti:', req.method, req.path, err.message);
  res.status(status).json({ ok: false, status: 'error', error: status >= 500 ? 'Server mein masla hua, thori der baad koshish karein.' : status === 413 ? 'Bohat bari cheez bheji.' : err.message || 'Ghalat request.' });
});

store.ready
  .then(loadUsers)
  .then(async () => { const m = await store.meta.get('payout:allow').catch(() => null); payoutAllow = new Set(Array.isArray(m?.value) ? m.value : []); })
  .then(loadKhatas)
  .then(async () => {
    push = await setupPush(store);
    // Server jaag raha ho to khud bhi har 5 minute check kare (GitHub wala ping backup hai)
    setInterval(() => runReminders(new Date()).catch((e) => console.error('Reminder:', e.message)), 5 * 60 * 1000);
  })
  .then(() => {
    const server = app.listen(PORT, () => console.log(`Dosti Khata chal raha hai: http://localhost:${PORT} (store: ${store.kind}, screenshots: ${utapi ? 'uploadthing' : 'database'})`));
    // Naya deploy (SIGTERM): nayi requests band, live connections band, bacha hua kaam (max 8 second) poora, phir band
    let closing = false;
    const stop = async (sig) => {
      if (closing) return; closing = true;
      console.log(`${sig}: band ho raha hai...`);
      server.close();
      for (const set of streams.values()) for (const r of set) try { r.end(); } catch {}
      await Promise.race([Promise.allSettled([...pending]), new Promise((r) => setTimeout(r, 8000))]);
      process.exit(0);
    };
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));
  })
  .catch((e) => { console.error('Start nahi hua:', e.message); process.exit(1); });

// Kahin koi promise bina catch reh gaya to server gire nahi, sirf log ho
process.on('unhandledRejection', (e) => console.error('Unhandled:', e?.message || e));
