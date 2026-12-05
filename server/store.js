// Data store: MONGODB_URI ho to MongoDB, warna local JSON files (sirf development ke liye).
// Collections: entries (kharche/payments), users, files (purane screenshots), khatas, invites, activity,
// Mera Hisaab (accounts, ptx, contacts, prefs, links), aur scale ke liye:
//  - gone: mitai hui cheezon ki parchi (tombstone), taake phone ko "sirf jo badla" bheja ja sake
//  - balances: har khate ka bana hua hisaab (har dafa saari entries jodni na parein)
//  - registers: unique cheezon (username, Google, do logon ka khata) ki alag fehrist, taake kal database
//    tukron (shards) mein baant sakein. Shard ke saath unique index sirf shard key ke saath ho sakta hai.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

/* ---------------- paisa ----------------
   Paisa poore number (paisa) mein rakha jata hai: amountP = 12345 matlab Rs 123.45.
   Decimal (123.45) computer mein bilkul theek nahi rehta (0.1 + 0.2 = 0.30000000000000004).
   Purana rupay wala field (amount) bhi saath likha jata hai (expand/contract): agar kabhi purana code
   wapas chalana pare to woh bhi sahi parhe. Parhte waqt paisa wala field hi asal maana jata hai. */
export const MONEY = {
  entries: { num: ['amount'], map: ['shares'], arr: ['parts'] },
  ptx: { num: ['amount', 'toAmount', 'payoutAmount'] },
  accounts: { num: ['opening'] },
};
export const toP = (v) => Math.round(Number(v) * 100);
export const fromP = (p) => p / 100;
const okNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

// Likhne se pehle: har paise wale field ke saath us ka paisa (P) wala field
export function moneyIn(data, spec) {
  if (!spec || !data || typeof data !== 'object') return data;
  const out = { ...data };
  for (const f of spec.num || []) {
    if (!(f in out)) continue;
    if (out[f] === null) { out[f + 'P'] = null; continue; }
    if (!okNum(out[f])) continue;
    out[f + 'P'] = toP(out[f]);
    out[f] = fromP(out[f + 'P']);
  }
  for (const f of spec.map || []) {
    if (!(f in out) || !out[f] || typeof out[f] !== 'object') continue;
    const p = {};
    for (const [k, v] of Object.entries(out[f])) if (okNum(v)) p[k] = toP(v);
    out[f + 'P'] = p;
    out[f] = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, fromP(v)]));
  }
  for (const f of spec.arr || []) {
    if (!(f in out)) continue;
    if (out[f] === null) { out[f + 'P'] = null; continue; }
    if (!Array.isArray(out[f])) continue;
    out[f + 'P'] = out[f].map(toP);
    out[f] = out[f + 'P'].map(fromP);
  }
  return out;
}
// Parhte waqt: paisa wala field asal; bahar sirf rupay (app aur API pehle jaise)
export function moneyOut(row, spec) {
  if (!spec || !row || typeof row !== 'object') return row;
  for (const f of spec.num || []) {
    if (typeof row[f + 'P'] === 'number') row[f] = fromP(row[f + 'P']);
    delete row[f + 'P'];
  }
  for (const f of spec.map || []) {
    const p = row[f + 'P'];
    if (p && typeof p === 'object') row[f] = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, fromP(v)]));
    delete row[f + 'P'];
  }
  for (const f of spec.arr || []) {
    if (Array.isArray(row[f + 'P'])) row[f] = row[f + 'P'].map(fromP);
    delete row[f + 'P'];
  }
  return row;
}
// Kisi bhi repo ko paisa wala bana do (sab andar aane / bahar jane wale rows par)
function withMoney(repo, spec) {
  const out = (r) => moneyOut(r, spec);
  const wrapped = { ...repo };
  for (const k of Object.keys(repo)) {
    const fn = repo[k];
    if (typeof fn !== 'function') continue;
    wrapped[k] = async (...args) => {
      if (k === 'create') args[0] = moneyIn(args[0], spec);
      if (k === 'update') args[1] = moneyIn(args[1], spec);
      if (k === 'bulkPatch') args[0] = args[0].map((x) => ({ ...x, patch: moneyIn(x.patch, spec) }));
      const r = await fn(...args);
      if (Array.isArray(r)) return r.map(out);
      if (r instanceof Map) return r;
      return out(r);
    };
  }
  return wrapped;
}

const ENTRY_FIELDS = ['khataId', 'clientId', 'parts', 'type', 'amount', 'note', 'category', 'date', 'time', 'paidBy', 'shares', 'split', 'from', 'to', 'createdBy', 'updatedBy', 'fileId', 'fileUrl', 'fileKey', 'confirmedAt', 'confirmedBy', 'amountP', 'sharesP', 'partsP'];
const GONE_DAYS = 180; // mitai hui cheez ki parchi itne din. Is se purana phone poora data dobara leta hai.
export const SYNC_MAX_AGE = 150 * 864e5;

function mongoStore(uri) {
  const Entry = mongoose.models.Entry || mongoose.model('Entry', new mongoose.Schema(
    {
      type: { type: String, enum: ['expense', 'payment', 'loan'], required: true },
      amount: { type: Number, required: true, min: 0 },
      amountP: Number, // paisa (asal)
      note: { type: String, default: '' },
      category: { type: String, default: 'other' },
      date: { type: String, required: true }, // YYYY-MM-DD
      time: String, // HH:mm (Pakistan time)
      paidBy: String,
      shares: { type: Object, default: {} },
      sharesP: Object,
      split: String,
      from: String,
      to: String,
      createdBy: String,
      updatedBy: String,
      clientId: String,
      khataId: String, // na ho to purana (Aizaz-Abdullah) khata
      fileId: String, // screenshot kis entry ka (files route)
      fileUrl: String,
      fileKey: String,
      confirmedAt: String,
      confirmedBy: String,
      parts: [Number],
      partsP: [Number],
    },
    // Indexes migrate() khud banata hai (purana poori-app wala unique clientId hata kar)
    { timestamps: true, minimize: false, autoIndex: false }
  ).index({ khataId: 1, date: 1 }).index({ khataId: 1, updatedAt: 1 }).index({ createdBy: 1 })
    .index({ fileId: 1 }, { sparse: true }).index({ clientId: 1 }, { sparse: true })
    // clientId sirf khate ke andar unique (shard key khataId ke saath chal sake)
    .index({ khataId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }));
  const User = mongoose.models.User || mongoose.model('User', new mongoose.Schema(
    {
      _id: String, name: String, pinHash: String, pinSalt: String,
      // Naye accounts (Google / bina login): PIN server par nahi, token ki chaabi tokenKey
      tokenKey: String,
      // (Ab asal pehra registers ka hai. Yeh do index abhi double hifazat; sharding ke waqt hatenge.)
      username: { type: String, index: { unique: true, sparse: true } },
      googleSub: { type: String, index: { unique: true, sparse: true } },
      email: String,
      guest: Boolean,
      tokenGen: Number, // badhao to purane sab login band (sab phones se log out)
    },
    { timestamps: true }
  ));
  const File = mongoose.models.File || mongoose.model('File', new mongoose.Schema(
    { mime: String, size: Number, data: Buffer, by: String },
    { timestamps: true }
  ));

  const Sub = mongoose.models.Sub || mongoose.model('Sub', new mongoose.Schema(
    { user: { type: String, index: true }, endpoint: { type: String, unique: true }, keys: Object, ua: String },
    { timestamps: true }
  ));
  const Activity = mongoose.models.Activity || mongoose.model('Activity', new mongoose.Schema(
    { action: String, key: String, by: String, khataId: String, at: { type: Date, index: true }, before: Object, after: Object, changes: Array },
    { minimize: false }
  ).index({ khataId: 1, at: -1 }));
  // Mera Hisaab: har bande ka apna (owner). clientId sirf owner ke andar unique.
  const flex = (name) => mongoose.models[name] || mongoose.model(name, new mongoose.Schema(
    { owner: String, clientId: String },
    { strict: false, timestamps: true, minimize: false, autoIndex: false }
  ).index({ owner: 1, updatedAt: 1 }).index({ clientId: 1 }, { sparse: true })
    .index({ owner: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }));
  const Account = flex('Account'), Ptx = flex('Ptx'), Contact = flex('Contact'), Pref = flex('Pref'), Link = flex('Link');
  // Khate: do dost (members). pair = dono ids (sorted) taake ek jodi ka ek hi khata ho
  const Khata = mongoose.models.Khata || mongoose.model('Khata', new mongoose.Schema(
    {
      _id: String, members: { type: [String], index: true }, pair: { type: String, index: { unique: true } }, createdBy: String, nicknames: { type: Object, default: {} },
      // Group: type 'group', naam, admin, sirf-naam wale log (ghosts), join ki darkhwastein (pending)
      type: String, name: String, admin: String, ghosts: { type: Array, default: [] }, pending: { type: Array, default: [] },
    },
    { timestamps: true, minimize: false }
  ));
  const Invite = mongoose.models.Invite || mongoose.model('Invite', new mongoose.Schema(
    { from: { type: String, index: true }, to: { type: String, index: true }, status: String, group: String },
    { timestamps: true }
  ).index({ to: 1, status: 1 }).index({ from: 1, status: 1 }));
  const Meta = mongoose.models.Meta || mongoose.model('Meta', new mongoose.Schema({ _id: String, value: mongoose.Schema.Types.Mixed }));
  // Har login = ek device (session). Hataya to doc mita do.
  const Session = mongoose.models.Session || mongoose.model('Session', new mongoose.Schema(
    { _id: String, user: { type: String, index: true } },
    { strict: false, minimize: false, versionKey: false }
  ));
  // scope: khata id (entries) ya "o:<owner>" (Mera Hisaab). Purani parchi khud mit jati hai (TTL).
  const Gone = mongoose.models.Gone || mongoose.model('Gone', new mongoose.Schema(
    { scope: String, col: String, key: String, cid: String, at: Date },
    { versionKey: false }
  ).index({ scope: 1, at: 1 }).index({ at: 1 }, { expireAfterSeconds: GONE_DAYS * 86400 }));
  const Balance = mongoose.models.Balance || mongoose.model('Balance', new mongoose.Schema(
    { _id: String, at: Number, data: Object }, { minimize: false, versionKey: false }
  ));
  const Register = mongoose.models.Register || mongoose.model('Register', new mongoose.Schema(
    { _id: String, ref: String }, { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
  ));

  const so = (session) => (session ? { session } : {});
  const repo = (M, fields) => ({
    all: async (q = {}, opts = {}) => { let c = M.find(q, opts.select || null); if (opts.sort) c = c.sort(opts.sort); if (opts.limit) c = c.limit(opts.limit); return c.lean(); },
    find: async (q) => M.findOne(q).lean(),
    get: async (id) => M.findById(id).lean(),
    create: async (data) => (await M.create(fields ? pick(data, fields) : data)).toObject(),
    update: async (id, data, session) => M.findByIdAndUpdate(id, fields ? pick(data, fields) : data, { returnDocument: 'after', ...so(session) }).lean(),
    remove: async (id) => M.findByIdAndDelete(id).lean(),
    removeWhere: async (q) => (await M.deleteMany(q)).deletedCount || 0,
    // Kuch fields mita do (unique index wale null nahi, poore hatane parte hain)
    wipe: async (id, set, unset = []) => M.findByIdAndUpdate(id, { $set: set, $unset: Object.fromEntries(unset.map((k) => [k, 1])) }, { returnDocument: 'after' }).lean(),
    // Badli hui cheezein (updatedAt is waqt ke baad)
    since: async (q, ms) => M.find({ ...q, updatedAt: { $gt: new Date(ms) } }).lean(),
  });

  // Purana poori-app wala unique clientId index hatao (shards mein nahi chalta), naye bana do
  async function fixIndexes(M) {
    try {
      const ix = await M.collection.indexes();
      const old = ix.find((i) => i.name === 'clientId_1' && i.unique);
      if (old) { await M.collection.dropIndex('clientId_1'); console.log(`migrate: ${M.modelName} ka purana unique clientId index hataya`); }
    } catch (e) { if (e?.codeName !== 'NamespaceNotFound') throw e; }
    await M.createIndexes();
  }

  // Paisa wale field purani rows par (ek dafa; updatedAt nahi badalta)
  async function backfillMoney(M, spec) {
    const first = (spec.num || [])[0];
    const q = { [first + 'P']: { $exists: false } };
    let n = 0, ops = [];
    for await (const d of M.collection.find(q)) {
      const vals = {};
      for (const f of [...(spec.num || []), ...(spec.map || []), ...(spec.arr || [])]) if (f in d) vals[f] = d[f];
      const conv = moneyIn(vals, spec);
      const set = Object.fromEntries(Object.entries(conv).filter(([k]) => k.endsWith('P')));
      if (!(first + 'P' in set)) set[first + 'P'] = null; // raqam hi nahi: dobara na dekho
      ops.push({ updateOne: { filter: { _id: d._id }, update: { $set: set } } });
      if (ops.length >= 500) { await M.collection.bulkWrite(ops, { ordered: false }); n += ops.length; ops = []; }
    }
    if (ops.length) { await M.collection.bulkWrite(ops, { ordered: false }); n += ops.length; }
    if (n) console.log(`migrate: ${M.modelName} ${n} rows par paisa likha`);
  }

  // Purane users / khaton ki unique cheezein register mein (ek dafa)
  async function backfillRegisters() {
    if (await Meta.findById('migr:registers-v1').lean()) return;
    const docs = [];
    for await (const u of User.find({}, { username: 1, googleSub: 1 }).lean().cursor()) {
      if (u.username) docs.push({ _id: 'u:' + u.username, ref: u._id });
      if (u.googleSub) docs.push({ _id: 'g:' + u.googleSub, ref: u._id });
    }
    for await (const k of Khata.find({ type: { $ne: 'group' } }, { pair: 1 }).lean().cursor()) if (k.pair) docs.push({ _id: 'p:' + k.pair, ref: k._id });
    for (let i = 0; i < docs.length; i += 1000) {
      try { await Register.insertMany(docs.slice(i, i + 1000), { ordered: false }); }
      catch (e) { if (e?.code !== 11000 && !e?.writeErrors?.every((w) => w.code === 11000)) throw e; }
    }
    await Meta.create({ _id: 'migr:registers-v1', value: new Date().toISOString() }).catch(() => {});
    if (docs.length) console.log(`migrate: ${docs.length} registers bane`);
  }

  // Purani entries / log par khataId nahi tha (= Aizaz-Abdullah ka purana khata). Ek dafa likh do,
  // taake har query seedha khataId se index par chale (poora collection na parhna pare).
  // Har deploy par yeh sab (indexes, purani rows ki safai) dobara chalta tha: server ko jagne mein ~15 second.
  // Ab ek dafa chal kar nishan (meta) laga deta hai. Naya index / naya backfill jodo to BOOT_V barhao.
  const BOOT_V = 'migr:boot-v1';
  async function migrate() {
    if (await Meta.findById(BOOT_V).lean().catch(() => null)) return;
    await migrateNow();
    await Meta.create({ _id: BOOT_V, value: new Date().toISOString() }).catch(() => {});
  }
  async function migrateNow() {
    for (const M of [Entry, Activity]) {
      const r = await M.updateMany({ $or: [{ khataId: { $exists: false } }, { khataId: null }, { khataId: '' }] }, { $set: { khataId: 'k_legacy' } }, { timestamps: false });
      if (r.modifiedCount) console.log(`migrate: ${M.modelName} ${r.modifiedCount} purani rows par khataId lagaya`);
    }
    for (const M of [Entry, Account, Ptx, Contact, Pref, Link]) await fixIndexes(M);
    await Promise.all([Gone.createIndexes(), Balance.createIndexes(), Register.createIndexes()]);
    await backfillMoney(Entry, MONEY.entries);
    await backfillMoney(Ptx, MONEY.ptx);
    await backfillMoney(Account, MONEY.accounts);
    await backfillRegisters();
  }

  // Ek se zyada likhai: ya sab, ya kuch nahi (transaction). Replica set na ho (local) to seedha.
  async function tx(fn) {
    const session = await mongoose.startSession();
    try {
      let out;
      await session.withTransaction(async () => { out = await fn(session); });
      return out;
    } catch (e) {
      if (e?.code === 20 || /replica set|Transaction numbers/i.test(e?.message || '')) return fn(null);
      throw e;
    } finally { await session.endSession(); }
  }
  const maxBy = async (M, field, match, timeField) => {
    const rows = await M.aggregate([{ $match: match }, { $group: { _id: '$' + field, t: { $max: '$' + timeField } } }]);
    return new Map(rows.map((r) => [r._id, r.t ? new Date(r.t).getTime() : 0]));
  };

  const entries = repo(Entry, ENTRY_FIELDS);
  const flexRepo = (M) => ({ ...repo(M), ownSince: async (owner, ms) => M.find({ owner, updatedAt: { $gt: new Date(ms) } }).lean() });
  return {
    kind: 'mongodb',
    ready: mongoose.connect(uri, { dbName: process.env.MONGODB_DB || 'dosti_khata', maxPoolSize: Number(process.env.MONGO_POOL || 20), serverSelectionTimeoutMS: 15000 }).then(migrate),
    tx,
    entries: withMoney({
      ...entries,
      // Sirf diye gaye khaton ki entries (index: khataId)
      inKhatas: async (ids) => (ids.length ? Entry.find({ khataId: { $in: ids } }).lean() : []),
      inKhatasSince: async (ids, ms) => (ids.length ? Entry.find({ khataId: { $in: ids }, updatedAt: { $gt: new Date(ms) } }).lean() : []),
      onDay: async (ids, date) => (ids.length ? Entry.find({ khataId: { $in: ids }, date }).lean() : []),
      lastChange: async (ids) => (ids.length ? maxBy(Entry, 'khataId', { khataId: { $in: ids } }, 'updatedAt') : new Map()),
      // Kai entries ek saath badlo (ek hi chakkar), transaction ke andar bhi
      bulkPatch: async (list, session) => {
        if (!list.length) return [];
        const now = new Date();
        await Entry.bulkWrite(list.map(({ id, patch }) => ({ updateOne: { filter: { _id: id }, update: { $set: { ...pick(patch, ENTRY_FIELDS), updatedAt: now } } } })), { ordered: true, timestamps: false, ...so(session) });
        return [];
      },
    }, MONEY.entries),
    users: repo(User),
    files: repo(File),
    meta: repo(Meta),
    sessions: repo(Session),
    activity: {
      ...repo(Activity),
      recent: async (n) => Activity.find().sort({ at: -1 }).limit(n).lean(),
      // Sirf mere khaton ka taaza log (pehle poori app ka aakhri 1000 aata tha: log barhne par apna log gum ho jata)
      recentIn: async (ids, n) => (ids.length ? Activity.find({ khataId: { $in: ids } }).sort({ at: -1 }).limit(n).lean() : []),
      inSince: async (ids, ms, n) => (ids.length ? Activity.find({ khataId: { $in: ids }, at: { $gt: new Date(ms) } }).sort({ at: -1 }).limit(n).lean() : []),
    },
    subs: { ...repo(Sub), users: async () => Sub.distinct('user') },
    accounts: withMoney(flexRepo(Account), MONEY.accounts), ptx: withMoney(flexRepo(Ptx), MONEY.ptx),
    contacts: flexRepo(Contact), prefs: flexRepo(Pref), links: flexRepo(Link),
    khatas: repo(Khata), invites: repo(Invite),
    gone: {
      add: async (rows) => { if (rows.length) await Gone.insertMany(rows.map((r) => ({ ...r, at: new Date() }))); },
      since: async (scopes, ms) => (scopes.length ? Gone.find({ scope: { $in: scopes }, at: { $gt: new Date(ms) } }).lean() : []),
      lastChange: async (scopes) => (scopes.length ? maxBy(Gone, 'scope', { scope: { $in: scopes } }, 'at') : new Map()),
    },
    balances: {
      get: async (ids) => (ids.length ? Balance.find({ _id: { $in: ids } }).lean() : []),
      put: async (id, at, data) => Balance.updateOne({ _id: id }, { $set: { at, data } }, { upsert: true }),
      // Sirf tab likho jab beech mein kisi aur ne na likha ho (at wohi ho): do requests ek doosre ka hisaab na mitayein
      cas: async (id, oldAt, at, data) => (await Balance.updateOne({ _id: id, at: oldAt }, { $set: { at, data } })).modifiedCount === 1,
    },
    registers: {
      // Pehle aao pehle pao: mil gaya to true, kisi aur ka hai to false
      claim: async (id, ref, session) => {
        try { await Register.create([{ _id: id, ref }], so(session)); return true; }
        catch (e) { if (e?.code === 11000) return false; throw e; }
      },
      get: async (id) => (await Register.findById(id).lean())?.ref || null,
      release: async (id, ref) => { await Register.deleteOne(ref ? { _id: id, ref } : { _id: id }); },
    },
  };
}

function pick(o, fields) {
  const out = Object.fromEntries(fields.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  for (const k of fields) if (o[k] === null) out[k] = null;
  return out;
}

function fileRepo(file, fields, idGiven = false) {
  const load = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
  const save = (rows) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(rows)); };
  const match = (r, q) => Object.entries(q).every(([k, v]) => (v && typeof v === 'object' && Array.isArray(v.$in) ? v.$in.includes(r[k]) : r[k] === v));
  // Har likhai ka waqt pichli se aage (ek hi millisecond mein do likhai ho to bhi "baad mein" sahi rahe)
  let last = 0;
  const stamp = () => { last = Math.max(Date.now(), last + 1); return new Date(last).toISOString(); };
  return {
    load, save, stamp,
    all: async (q = {}, opts = {}) => { let rows = load().filter((r) => match(r, q)); if (opts.limit) rows = rows.slice(0, opts.limit); return rows; },
    find: async (q) => load().find((r) => match(r, q)) || null,
    get: async (id) => load().find((r) => r._id === id) || null,
    create: async (data) => {
      const rows = load();
      const now = stamp();
      if (idGiven && data._id && rows.some((r) => r._id === data._id)) throw Object.assign(new Error('duplicate key'), { code: 11000 });
      const clean = fields ? pick(data, fields) : { ...data };
      if (clean.data && Buffer.isBuffer(clean.data)) clean.data = clean.data.toString('base64');
      const row = { _id: idGiven && data._id ? data._id : crypto.randomBytes(12).toString('hex'), ...clean, createdAt: now, updatedAt: now };
      rows.push(row); save(rows);
      return row;
    },
    update: async (id, data) => {
      const rows = load();
      const i = rows.findIndex((r) => r._id === id);
      if (i < 0) return null;
      rows[i] = { ...rows[i], ...(fields ? pick(data, fields) : data), updatedAt: stamp() };
      save(rows);
      return rows[i];
    },
    remove: async (id) => {
      const rows = load();
      const row = rows.find((r) => r._id === id);
      save(rows.filter((r) => r._id !== id));
      return row || null;
    },
    removeWhere: async (q) => { const rows = load(); const keep = rows.filter((r) => !match(r, q)); save(keep); return rows.length - keep.length; },
    wipe: async (id, set, unset = []) => {
      const rows = load();
      const i = rows.findIndex((r) => r._id === id);
      if (i < 0) return null;
      const row = { ...rows[i], ...set, updatedAt: stamp() };
      for (const k of unset) delete row[k];
      rows[i] = row; save(rows);
      return row;
    },
    since: async (q, ms) => load().filter((r) => match(r, q) && Date.parse(r.updatedAt) > ms),
  };
}

export function createStore() {
  if (process.env.MONGODB_URI) return mongoStore(process.env.MONGODB_URI);
  const dir = path.resolve(process.env.DATA_DIR || 'data');
  const kOf = (x) => x.khataId || 'k_legacy';
  const flexF = (name, spec) => {
    const r = fileRepo(path.join(dir, name + '.json'), null);
    const out = { ...r, ownSince: async (owner, ms) => r.since({ owner }, ms) };
    delete out.load; delete out.save; delete out.stamp;
    return spec ? withMoney(out, spec) : out;
  };
  const entriesF = (() => {
    const r = fileRepo(path.join(dir, 'entries.json'), ENTRY_FIELDS);
    const base = { all: r.all, find: r.find, get: r.get, create: r.create, update: r.update, remove: r.remove, since: r.since };
    return withMoney({
      ...base,
      inKhatas: async (ids) => (await r.all()).filter((x) => ids.includes(kOf(x))),
      inKhatasSince: async (ids, ms) => (await r.all()).filter((x) => ids.includes(kOf(x)) && Date.parse(x.updatedAt) > ms),
      onDay: async (ids, date) => (await r.all()).filter((x) => ids.includes(kOf(x)) && x.date === date),
      lastChange: async (ids) => { const m = new Map(); for (const x of await r.all()) if (ids.includes(kOf(x))) m.set(kOf(x), Math.max(m.get(kOf(x)) || 0, Date.parse(x.updatedAt))); return m; },
      bulkPatch: async (list) => {
        const rows = r.load(); const now = r.stamp();
        for (const { id, patch } of list) { const i = rows.findIndex((x) => x._id === id); if (i >= 0) rows[i] = { ...rows[i], ...pick(patch, ENTRY_FIELDS), updatedAt: now }; }
        r.save(rows); return [];
      },
    }, MONEY.entries);
  })();
  const goneF = fileRepo(path.join(dir, 'gone.json'), null);
  const balF = fileRepo(path.join(dir, 'balances.json'), null, true);
  const regF = fileRepo(path.join(dir, 'registers.json'), null, true);
  const plain = (r) => { const o = { ...r }; delete o.load; delete o.save; delete o.stamp; return o; };
  return {
    kind: 'file',
    ready: Promise.resolve(),
    tx: async (fn) => fn(null),
    entries: entriesF,
    users: plain(fileRepo(path.join(dir, 'users.json'), null, true)),
    files: plain(fileRepo(path.join(dir, 'files.json'), null)),
    subs: (() => { const r = plain(fileRepo(path.join(dir, 'subs.json'), null)); return { ...r, users: async () => [...new Set((await r.all()).map((x) => x.user))] }; })(),
    meta: plain(fileRepo(path.join(dir, 'meta.json'), null, true)),
    sessions: plain(fileRepo(path.join(dir, 'sessions.json'), null, true)),
    accounts: flexF('accounts', MONEY.accounts),
    ptx: flexF('ptx', MONEY.ptx),
    contacts: flexF('contacts'),
    prefs: flexF('prefs'),
    links: flexF('links'),
    khatas: plain(fileRepo(path.join(dir, 'khatas.json'), null, true)),
    invites: plain(fileRepo(path.join(dir, 'invites.json'), null)),
    activity: (() => {
      const r = plain(fileRepo(path.join(dir, 'activity.json'), null));
      const recent = async (n, ids, ms) => (await r.all()).filter((a) => (!ids || ids.includes(kOf(a))) && (!ms || Date.parse(a.at) > ms)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, n);
      return { ...r, recent: (n) => recent(n), recentIn: (ids, n) => recent(n, ids), inSince: (ids, ms, n) => recent(n, ids, ms) };
    })(),
    gone: {
      add: async (rows) => { for (const x of rows) await goneF.create({ ...x, at: goneF.stamp() }); },
      since: async (scopes, ms) => (await goneF.all()).filter((g) => scopes.includes(g.scope) && Date.parse(g.at) > ms),
      lastChange: async (scopes) => { const m = new Map(); for (const g of await goneF.all()) if (scopes.includes(g.scope)) m.set(g.scope, Math.max(m.get(g.scope) || 0, Date.parse(g.at))); return m; },
    },
    balances: {
      get: async (ids) => (await balF.all()).filter((b) => ids.includes(b._id)),
      put: async (id, at, data) => { if (await balF.get(id)) await balF.update(id, { at, data }); else await balF.create({ _id: id, at, data }); },
      cas: async (id, oldAt, at, data) => { const b = await balF.get(id); if (!b || b.at !== oldAt) return false; await balF.update(id, { at, data }); return true; },
    },
    registers: {
      claim: async (id, ref) => { try { await regF.create({ _id: id, ref }); return true; } catch (e) { if (e?.code === 11000) return false; throw e; } },
      get: async (id) => (await regF.get(id))?.ref || null,
      release: async (id, ref) => { const x = await regF.get(id); if (x && (!ref || x.ref === ref)) await regF.remove(id); },
    },
  };
}
