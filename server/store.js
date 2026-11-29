// Data store: MONGODB_URI ho to MongoDB, warna local JSON files (sirf development ke liye).
// Teen collections: entries (kharche/payments), users (accounts + PIN), files (payment screenshots)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const ENTRY_FIELDS = ['khataId', 'clientId', 'parts', 'type', 'amount', 'note', 'category', 'date', 'time', 'paidBy', 'shares', 'split', 'from', 'to', 'createdBy', 'updatedBy', 'fileId', 'fileUrl', 'fileKey', 'confirmedAt', 'confirmedBy'];

function mongoStore(uri) {
  const Entry = mongoose.models.Entry || mongoose.model('Entry', new mongoose.Schema(
    {
      type: { type: String, enum: ['expense', 'payment', 'loan'], required: true },
      amount: { type: Number, required: true, min: 0 },
      note: { type: String, default: '' },
      category: { type: String, default: 'other' },
      date: { type: String, required: true }, // YYYY-MM-DD
      time: String, // HH:mm (Pakistan time)
      paidBy: String,
      shares: { type: Object, default: {} },
      split: String,
      from: String,
      to: String,
      createdBy: String,
      updatedBy: String,
      clientId: { type: String, index: { unique: true, sparse: true } },
      khataId: { type: String, index: true }, // na ho to purana (Aizaz-Abdullah) khata
      fileId: { type: String, index: { sparse: true } }, // screenshot kis entry ka (files route)
      fileUrl: String,
      fileKey: String,
      confirmedAt: String,
      confirmedBy: String,
      parts: [Number],
    },
    { timestamps: true, minimize: false }
  ).index({ khataId: 1, date: 1 }).index({ createdBy: 1 }));
  const User = mongoose.models.User || mongoose.model('User', new mongoose.Schema(
    {
      _id: String, name: String, pinHash: String, pinSalt: String,
      // Naye accounts (Google / bina login): PIN server par nahi, token ki chaabi tokenKey
      tokenKey: String,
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
  // Mera Hisaab: har bande ka apna (owner)
  const flex = (name) => mongoose.models[name] || mongoose.model(name, new mongoose.Schema(
    { owner: { type: String, index: true }, clientId: { type: String, index: { unique: true, sparse: true } } },
    { strict: false, timestamps: true, minimize: false }
  ));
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

  const repo = (M, fields) => ({
    all: async (q = {}, opts = {}) => { let c = M.find(q, opts.select || null); if (opts.sort) c = c.sort(opts.sort); if (opts.limit) c = c.limit(opts.limit); return c.lean(); },
    find: async (q) => M.findOne(q).lean(),
    get: async (id) => M.findById(id).lean(),
    create: async (data) => (await M.create(fields ? pick(data, fields) : data)).toObject(),
    update: async (id, data) => M.findByIdAndUpdate(id, fields ? pick(data, fields) : data, { new: true }).lean(),
    remove: async (id) => M.findByIdAndDelete(id).lean(),
    removeWhere: async (q) => (await M.deleteMany(q)).deletedCount || 0,
    // Kuch fields mita do (unique index wale null nahi, poore hatane parte hain)
    wipe: async (id, set, unset = []) => M.findByIdAndUpdate(id, { $set: set, $unset: Object.fromEntries(unset.map((k) => [k, 1])) }, { new: true }).lean(),
  });

  // Purani entries / log par khataId nahi tha (= Aizaz-Abdullah ka purana khata). Ek dafa likh do,
  // taake har query seedha khataId se index par chale (poora collection na parhna pare).
  async function migrate() {
    for (const M of [Entry, Activity]) {
      const r = await M.updateMany({ $or: [{ khataId: { $exists: false } }, { khataId: null }, { khataId: '' }] }, { $set: { khataId: 'k_legacy' } });
      if (r.modifiedCount) console.log(`migrate: ${M.modelName} ${r.modifiedCount} purani rows par khataId lagaya`);
    }
  }
  const entries = repo(Entry, ENTRY_FIELDS);
  return {
    kind: 'mongodb',
    ready: mongoose.connect(uri, { dbName: process.env.MONGODB_DB || 'dosti_khata', maxPoolSize: Number(process.env.MONGO_POOL || 20), serverSelectionTimeoutMS: 15000 }).then(migrate),
    // Sirf diye gaye khaton ki entries (index: khataId)
    entries: { ...entries, inKhatas: async (ids) => (ids.length ? Entry.find({ khataId: { $in: ids } }).lean() : []) },
    users: repo(User),
    files: repo(File),
    meta: repo(Meta),
    activity: {
      ...repo(Activity),
      recent: async (n) => Activity.find().sort({ at: -1 }).limit(n).lean(),
      // Sirf mere khaton ka taaza log (pehle poori app ka aakhri 1000 aata tha: log barhne par apna log gum ho jata)
      recentIn: async (ids, n) => (ids.length ? Activity.find({ khataId: { $in: ids } }).sort({ at: -1 }).limit(n).lean() : []),
    },
    subs: { ...repo(Sub), users: async () => Sub.distinct('user') },
    accounts: repo(Account), ptx: repo(Ptx), contacts: repo(Contact), prefs: repo(Pref), links: repo(Link),
    khatas: repo(Khata), invites: repo(Invite),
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
  return {
    all: async (q = {}, opts = {}) => { let rows = load().filter((r) => match(r, q)); if (opts.limit) rows = rows.slice(0, opts.limit); return rows; },
    find: async (q) => load().find((r) => match(r, q)) || null,
    get: async (id) => load().find((r) => r._id === id) || null,
    create: async (data) => {
      const rows = load();
      const now = new Date().toISOString();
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
      rows[i] = { ...rows[i], ...(fields ? pick(data, fields) : data), updatedAt: new Date().toISOString() };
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
      const row = { ...rows[i], ...set, updatedAt: new Date().toISOString() };
      for (const k of unset) delete row[k];
      rows[i] = row; save(rows);
      return row;
    },
  };
}

export function createStore() {
  if (process.env.MONGODB_URI) return mongoStore(process.env.MONGODB_URI);
  const dir = path.resolve(process.env.DATA_DIR || 'data');
  return {
    kind: 'file',
    ready: Promise.resolve(),
    entries: (() => { const r = fileRepo(path.join(dir, 'entries.json'), ENTRY_FIELDS); return { ...r, inKhatas: async (ids) => (await r.all()).filter((x) => ids.includes(x.khataId || 'k_legacy')) }; })(),
    users: fileRepo(path.join(dir, 'users.json'), null, true),
    files: fileRepo(path.join(dir, 'files.json'), null),
    subs: (() => { const r = fileRepo(path.join(dir, 'subs.json'), null); return { ...r, users: async () => [...new Set((await r.all()).map((x) => x.user))] }; })(),
    meta: fileRepo(path.join(dir, 'meta.json'), null, true),
    accounts: fileRepo(path.join(dir, 'accounts.json'), null),
    ptx: fileRepo(path.join(dir, 'ptx.json'), null),
    contacts: fileRepo(path.join(dir, 'contacts.json'), null),
    prefs: fileRepo(path.join(dir, 'prefs.json'), null),
    links: fileRepo(path.join(dir, 'links.json'), null),
    khatas: fileRepo(path.join(dir, 'khatas.json'), null, true),
    invites: fileRepo(path.join(dir, 'invites.json'), null),
    activity: (() => {
      const r = fileRepo(path.join(dir, 'activity.json'), null);
      const recent = async (n, ids) => (await r.all()).filter((a) => !ids || ids.includes(a.khataId || 'k_legacy')).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, n);
      return { ...r, recent: (n) => recent(n), recentIn: (ids, n) => recent(n, ids) };
    })(),
  };
}
