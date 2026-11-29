// Scale ki buniyad: paisa (paise mein), "sirf jo badla" sync, mitai hui entries ki parchi,
// save wala hisaab, registers (unique cheezein), /api/v1 aur purani app ko "update karo".
// SCALE_MONGO_URI ho to yehi sab asli MongoDB (replica set) par bhi chalta hai.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { moneyIn, moneyOut, MONEY } from '../server/store.js';
import { mergeEntries, mergeMine } from '../src/syncMerge.js';

const PORT = 3994;
const B = `http://localhost:${PORT}/api/v1`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-scale-'));
const MONGO = process.env.SCALE_MONGO_URI || '';
let srv;
const cred = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function call(p, { token, body, method, headers } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { 'x-khata-token': token } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let A, D, G1, G2;
const PINS = MONGO ? { a: '7391', d: '8264' } : { a: '6241', d: '2120' };
before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, MONGODB_URI: MONGO, MONGODB_DB: 'dk_scale_' + Date.now(), DATA_DIR: dir, GOOGLE_FAKE: '1', PORT: String(PORT), MIN_APP_BUILD: '2', PIN_AIZAZ: PINS.a, PIN_ABDULLAH: PINS.d, APP_SECRET: process.env.APP_SECRET || 'test-secret-'.padEnd(40, 'x') },
    stdio: process.env.SCALE_DEBUG ? 'inherit' : 'ignore',
  });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://localhost:${PORT}/api/health`)).ok) break; } catch {} await sleep(100); }
  A = (await call('/login', { body: { user: 'aizaz', pin: PINS.a } })).data;
  D = (await call('/login', { body: { user: 'abdullah', pin: PINS.d } })).data;
  // Asli DB (live jaisa) par nakli Google band hai: wahan bina-login (guest) accounts
  const mk = async (o) => (MONGO ? (await call('/auth/guest', { body: { name: o.name } })).data : (await call('/auth/google', { body: { credential: cred(o) } })).data);
  G1 = await mk({ sub: 'sc1', email: 's1@x.com', name: 'Sana' });
  G2 = await mk({ sub: 'sc2', email: 's2@x.com', name: 'Omar' });
});
after(() => { srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('paisa: andar paise (poora number), bahar rupay', () => {
  const x = moneyIn({ amount: 0.1 + 0.2, shares: { a: 0.29, b: 0.01 }, parts: [10.1, 20.2] }, MONEY.entries);
  assert.equal(x.amountP, 30);
  assert.equal(x.amount, 0.3);
  assert.deepEqual(x.sharesP, { a: 29, b: 1 });
  assert.deepEqual(x.partsP, [1010, 2020]);
  // Paisa wala field asal: purana rupay wala ghalat bhi ho to paisa jeetay
  const out = moneyOut({ amount: 999, amountP: 12345, shares: { a: 1 }, sharesP: { a: 50 }, parts: null, partsP: null }, MONEY.entries);
  assert.equal(out.amount, 123.45);
  assert.deepEqual(out.shares, { a: 0.5 });
  assert.equal('amountP' in out, false);
  // Purani row (paisa nahi) waisi hi
  assert.equal(moneyOut({ amount: 50 }, MONEY.entries).amount, 50);
  assert.equal(moneyIn({ toAmount: null }, MONEY.ptx).toAmountP, null);
});

test('/api/v1 chalta hai, purana /api bhi; bohat purani app ko 426', async () => {
  assert.equal((await call('/account', { token: A.token })).status, 200);
  const old = await fetch(`http://localhost:${PORT}/api/account`, { headers: { 'x-khata-token': A.token } });
  assert.equal(old.status, 200);
  const r = await call('/account', { token: A.token, headers: { 'x-app-build': '1' } });
  assert.equal(r.status, 426);
  assert.equal(r.data.update, true);
  assert.equal((await call('/account', { token: A.token, headers: { 'x-app-build': '2' } })).status, 200);
});

test('sync: pehli dafa poora, phir sirf badla; mitai hui ki parchi; "sirf apna" doosre se gayab', async () => {
  const a1 = await call('/entries', { token: A.token, body: { type: 'expense', amount: 1000.5, paidBy: 'aizaz', split: 'half', clientId: 'sc-entry-0001', date: '2026-10-05' } });
  assert.equal(a1.status, 201);
  assert.equal(a1.data.amount, 1000.5);
  const f = (await call('/sync', { token: D.token, body: {} })).data;
  assert.equal(f.full, true);
  assert.ok(f.rows.some((r) => r.clientId === 'sc-entry-0001'));
  const known = f.khatas.map((k) => k.id);
  await sleep(20);
  // Kuch nahi badla
  const quiet = (await call('/sync', { token: D.token, body: { since: Date.now() - 5, known } })).data;
  assert.equal(quiet.full, false);
  assert.equal(quiet.rows.length, 0);
  assert.equal(quiet.gone.length, 0);
  // Nayi entry: sirf woh aaye
  const since = Date.now() - 1;
  await sleep(5);
  const a2 = await call('/entries', { token: A.token, body: { type: 'payment', amount: 200, from: 'aizaz', clientId: 'sc-entry-0002', date: '2026-10-06' } });
  assert.equal(a2.status, 201);
  const d1 = (await call('/sync', { token: D.token, body: { since, known } })).data;
  assert.deepEqual(d1.rows.map((r) => r.clientId), ['sc-entry-0002']);
  assert.ok(d1.activity.length >= 1);
  // Mitao: parchi aaye
  const since2 = Date.now() - 1;
  await sleep(5);
  assert.equal((await call('/entries/sc-entry-0002', { token: A.token, method: 'DELETE' })).status, 200);
  const d2 = (await call('/sync', { token: D.token, body: { since: since2, known } })).data;
  assert.ok(d2.gone.includes(String(a2.data._id)));
  // Phone par jodna: purane data se mitai hui nikli, baqi rahi
  const merged = mergeEntries({ rows: [...f.rows, a2.data], activity: f.activity }, d2);
  assert.equal(merged.rows.some((r) => r.clientId === 'sc-entry-0002'), false);
  assert.ok(merged.rows.some((r) => r.clientId === 'sc-entry-0001'));
  // Kharcha "sirf aizaz ka" ban gaya: Abdullah ko gayab ho jaye
  const since3 = Date.now() - 1;
  await sleep(5);
  const up = await call('/entries/sc-entry-0001', { token: A.token, method: 'PUT', body: { type: 'expense', amount: 1000.5, paidBy: 'aizaz', split: 'self', date: '2026-10-05' } });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  const d3 = (await call('/sync', { token: D.token, body: { since: since3, known } })).data;
  assert.ok(d3.gone.includes(String(a1.data._id)));
  assert.equal(d3.rows.some((r) => r.clientId === 'sc-entry-0001'), false);
});

test('sync: naya khata (known mein nahi) poora aata hai', async () => {
  const req = await call('/khatas/request', { token: G1.token, body: { username: '@' + G2.profile.username } });
  assert.equal(req.data.sent, true);
  const inc = (await call('/sync', { token: G2.token, body: {} })).data.requests.incoming;
  const acc = await call(`/khatas/requests/${inc[0].id}/accept`, { token: G2.token, body: {} });
  const kid = acc.data.khata.id;
  // Pehle se G1 ne entry daali (G2 ka phone abhi is khate ko nahi janta)
  const before = (await call('/sync', { token: G2.token, body: {} })).data;
  const knownOld = before.khatas.map((k) => k.id).filter((id) => id !== kid);
  await call('/entries', { token: G1.token, body: { khataId: kid, type: 'payment', amount: 75.25, from: G1.me, clientId: 'sc-new-k-0001', date: '2026-09-01' } });
  const d = (await call('/sync', { token: G2.token, body: { since: Date.now() - 60000, known: knownOld } })).data;
  assert.ok(d.fresh.includes(kid));
  assert.deepEqual(d.rows.filter((r) => r.khataId === kid).map((r) => [r.clientId, r.amount]), [['sc-new-k-0001', 75.25]]);
});

test('registers: ek username ek ka, do logon ka ek hi khata', async () => {
  const mine = await call('/account/username', { token: G1.token, body: { username: 'sana_khan' } });
  assert.equal(mine.status, 200, JSON.stringify(mine.data));
  const taken = await call('/account/username', { token: G2.token, body: { username: 'sana_khan' } });
  assert.equal(taken.status, 409);
  // Purana naam chhoot gaya: ab koi aur le sakta hai
  const back = await call('/account/username', { token: G2.token, body: { username: G1.profile.username } });
  assert.equal(back.status, 200, JSON.stringify(back.data));
  // Do dafa request = wohi ek khata
  const again = await call('/khatas/request', { token: G2.token, body: { username: '@sana_khan' } });
  const ks = (await call('/sync', { token: G2.token, body: {} })).data.khatas.filter((k) => k.type !== 'group' && (k.members || []).includes(G1.me));
  assert.ok(again.status < 500);
  assert.equal(ks.length, 1);
});

test('Mera Hisaab sync: sirf badla, mitaya hua parchi se', async () => {
  const f = (await call('/me/sync', { token: G1.token, body: {} })).data;
  assert.equal(f.full, true);
  const since = Date.now() - 1;
  await sleep(5);
  const acc = await call('/me/accounts', { token: G1.token, body: { name: 'Wallet', kind: 'cash', opening: 1234.56, clientId: 'sc-acc-000001' } });
  assert.equal(acc.status, 201);
  assert.equal(acc.data.opening, 1234.56);
  const d = (await call('/me/sync', { token: G1.token, body: { since } })).data;
  assert.equal(d.full, false);
  assert.deepEqual(d.accounts.map((a) => a.name), ['Wallet']);
  assert.equal(d.accounts[0].opening, 1234.56);
  const since2 = Date.now() - 1;
  await sleep(5);
  assert.equal((await call('/me/accounts/sc-acc-000001', { token: G1.token, method: 'DELETE' })).status, 200);
  const d2 = (await call('/me/sync', { token: G1.token, body: { since: since2 } })).data;
  assert.deepEqual(d2.gone.accounts, [String(acc.data._id)]);
  const m = mergeMine({ ...f, accounts: [...f.accounts, acc.data] }, d2);
  assert.equal(m.mine.accounts.some((a) => a.name === 'Wallet'), false);
});

test('group: naam ki jagah asli banda (sab entries ek saath), aur hisaab save', async () => {
  const g = (await call('/groups', { token: A.token, body: { name: 'Trip' } })).data.khata;
  const gh = (await call(`/groups/${g.id}/ghost`, { token: A.token, body: { name: 'Bilal' } })).data;
  const ghost = gh.members.find((m) => m.startsWith('g_'));
  await call('/entries', { token: A.token, body: { khataId: g.id, type: 'expense', amount: 300, paidBy: ghost, split: 'custom', shares: { aizaz: 150, [ghost]: 150 }, clientId: 'sc-grp-000001', date: '2026-10-01' } });
  const link = (await call(`/groups/${g.id}/link`, { token: A.token, body: { ghost } })).data;
  const join = await call('/groups/join', { token: G1.token, body: { code: link.code } });
  assert.equal(join.data.member, true, JSON.stringify(join.data));
  const rows = (await call('/sync', { token: G1.token, body: {} })).data.rows.filter((r) => r.khataId === g.id);
  assert.equal(rows[0].paidBy, G1.me);
  assert.deepEqual(rows[0].shares, { aizaz: 150, [G1.me]: 150 });
  // Hisaab barabar nahi: G1 ko nikal nahi sakte (save wale hisaab se pata chala)
  const rm = await call(`/groups/${g.id}/remove/${G1.me}`, { token: A.token, body: {} });
  assert.equal(rm.status, 400);
  if (!MONGO) {
    const bal = JSON.parse(fs.readFileSync(path.join(dir, 'balances.json'), 'utf8'));
    const b = bal.find((x) => x._id === g.id);
    assert.equal(b.data.kind, 'group');
    assert.deepEqual(b.data.pairs.map((p) => [p.from, p.to, p.amount]), [['aizaz', G1.me, 150]]);
    // Disk par paisa
    const e = JSON.parse(fs.readFileSync(path.join(dir, 'entries.json'), 'utf8')).find((x) => x.clientId === 'sc-grp-000001');
    assert.equal(e.amountP, 30000);
    assert.equal(e.sharesP[G1.me], 15000);
  }
});

test('Google juda account: PIN se login band', { skip: !!MONGO && 'asli DB par nakli Google band' }, async () => {
  const l = await call('/account/google', { token: D.token, body: { credential: cred({ sub: 'sc-abd', email: 'abd@x.com' }) } });
  assert.equal(l.data.google, true, JSON.stringify(l.data));
  const p = await call('/login', { body: { user: 'abdullah', pin: '2120' } });
  assert.equal(p.status, 403);
  assert.equal(p.data.google, true);
  const g = await call('/auth/google', { body: { credential: cred({ sub: 'sc-abd', email: 'abd@x.com' }) } });
  assert.equal(g.data.me, 'abdullah');
});

