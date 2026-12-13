// Islamabad trip waale masle: qarz badalne par qarz hi rahe, group mein udhaar, har bande ka total,
// filter, "aap shamil nahi", screenshot, aur apne aap se "mil gaye?" na poochna.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { groupLedger, groupStats, groupMatch, groupFilterSum, groupPeopleOf } from '../server/ledger.js';
import { diff } from '../server/activity.js';

const PORT = 3995;
const B = `http://localhost:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-trip-'));
let srv;
async function call(p, { token, body, method } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { 'x-khata-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
// 1x1 png
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let A, D, gid, Bil, Zab;
before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, MONGODB_URI: '', DATA_DIR: dir, GOOGLE_FAKE: '1', PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  A = (await call('/login', { body: { user: 'aizaz', pin: '6241' } })).data;
  D = (await call('/login', { body: { user: 'abdullah', pin: '2120' } })).data;
  gid = (await call('/groups', { token: D.token, body: { name: 'Islamabad Trip', invite: ['aizaz'] } })).data.khata.id;
  const inv = (await call('/entries', { token: A.token })).data.requests.incoming.find((r) => r.group?.id === gid);
  await call(`/khatas/requests/${inv.id}/accept`, { token: A.token, body: {} });
  Bil = (await call(`/groups/${gid}/ghost`, { token: D.token, body: { name: 'Bilal' } })).data.people.find((p) => p.name === 'Bilal').id;
  Zab = (await call(`/groups/${gid}/ghost`, { token: D.token, body: { name: 'Zabihullah' } })).data.people.find((p) => p.name === 'Zabihullah').id;
});
after(() => { srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

const rowsOf = async (t, k) => (await call('/entries', { token: t })).data.rows.filter((r) => (r.khataId || 'k_legacy') === k);

test('do-bande khata: dost se liye (qarz) badlo to qarz hi rahe, aur "mil gaye?" dobara na pooche', async () => {
  const c = await call('/entries', { token: A.token, body: { type: 'loan', amount: 40000, from: 'abdullah', note: 'attestation', clientId: 'trip-loan-0001' } });
  assert.equal(c.status, 201);
  assert.equal(c.data.type, 'loan');
  assert.ok(c.data.confirmedAt); // khud likha: mil gaye
  const u = await call('/entries/trip-loan-0001', { token: A.token, method: 'PUT', body: { type: 'loan', amount: 45000, from: 'abdullah', note: 'attestation' } });
  assert.equal(u.data.type, 'loan');
  assert.equal(u.data.amount, 45000);
  assert.equal(u.data.from, 'abdullah'); assert.equal(u.data.to, 'aizaz');
  assert.ok(u.data.confirmedAt, 'lene wale ne khud badla: tasdeeq rahe');
  // Qisam badli (payment) aur wapas qarz: dono dafa wohi rehti hai jo bheji
  assert.equal((await call('/entries/trip-loan-0001', { token: A.token, method: 'PUT', body: { type: 'payment', amount: 45000, from: 'abdullah' } })).data.type, 'payment');
  assert.equal((await call('/entries/trip-loan-0001', { token: A.token, method: 'PUT', body: { type: 'loan', amount: 45000, from: 'abdullah' } })).data.type, 'loan');
  // Doosre (dene wale) ne likha qarz: raqam badle to lene wale ki tasdeeq dobara chahiye
  const d1 = await call('/entries', { token: D.token, body: { type: 'loan', amount: 1000, from: 'abdullah', clientId: 'trip-loan-0002' } });
  assert.equal(d1.data.confirmedAt ?? null, null);
  await call('/entries/trip-loan-0002/confirm', { token: A.token, body: {} });
  const d2 = await call('/entries/trip-loan-0002', { token: D.token, method: 'PUT', body: { type: 'loan', amount: 1200, from: 'abdullah' } });
  assert.equal(d2.data.confirmedAt ?? null, null);
});

test('group: udhaar (qarz) bana, badla, qisam badli; sirf un do ka hisaab', async () => {
  const ex = (amount, paidBy, shares, note, clientId) => call('/entries', { token: D.token, body: { khataId: gid, type: 'expense', amount, paidBy, shares, note, clientId, date: '2026-12-11' } });
  assert.equal((await ex(5000, 'abdullah', { aizaz: 1250, abdullah: 1250, [Bil]: 1250, [Zab]: 1250 }, 'Petrol', 'trip-g-0001')).status, 201);
  assert.equal((await ex(1500, 'abdullah', { abdullah: 500, [Bil]: 500, [Zab]: 500 }, 'Chai (Aizaz nahi)', 'trip-g-0002')).status, 201);
  // Aizaz (admin nahi) khud likhe: Bilal se udhaar liya
  const l = await call('/entries', { token: A.token, body: { khataId: gid, type: 'loan', amount: 5000, from: Bil, to: 'aizaz', note: 'Bilal se liye', clientId: 'trip-g-0003', screenshot: PNG } });
  assert.equal(l.status, 201);
  assert.equal(l.data.type, 'loan');
  assert.equal(l.data.category, 'loan');
  assert.ok(l.data.confirmedAt);
  assert.ok(l.data.fileId || l.data.fileUrl, 'group payment/qarz par screenshot');
  // Admin nahi: do aur logon ke beech qarz nahi likh sakta
  assert.equal((await call('/entries', { token: A.token, body: { khataId: gid, type: 'loan', amount: 10, from: Bil, to: Zab } })).status, 400);
  // Badlo: raqam + qisam qarz hi
  const u = await call('/entries/trip-g-0003', { token: A.token, method: 'PUT', body: { khataId: gid, groupMode: true, type: 'loan', amount: 5500, from: Bil, to: 'aizaz', note: 'Bilal se liye' } });
  assert.equal(u.data.type, 'loan'); assert.equal(u.data.amount, 5500); assert.ok(u.data.confirmedAt);
  assert.ok(u.data.fileId || u.data.fileUrl, 'badalne par purana screenshot rahe');
  // Qisam badli: payment
  const p = await call('/entries/trip-g-0003', { token: A.token, method: 'PUT', body: { khataId: gid, groupMode: true, type: 'payment', amount: 5500, from: Bil, to: 'aizaz' } });
  assert.equal(p.data.type, 'payment');
  await call('/entries/trip-g-0003', { token: A.token, method: 'PUT', body: { khataId: gid, groupMode: true, type: 'loan', amount: 5500, from: Bil, to: 'aizaz', note: 'Bilal se liye' } });
  // Hisaab: Aizaz -> Abdullah 1250 (petrol), Aizaz -> Bilal 5500 (qarz). Chai ka Aizaz par koi asar nahi.
  const rows = await rowsOf(A.token, gid);
  const gl = groupLedger(rows, [ 'abdullah', 'aizaz', Bil, Zab ]);
  const mine = gl.pairs.filter((x) => x.from === 'aizaz').map((x) => [x.to, x.amount]).sort();
  assert.deepEqual(mine, [['abdullah', 1250], [Bil, 5500]].sort());
  assert.equal(gl.net.aizaz, -6750);
  // History mein qisam ki tabdeeli
  const act = (await call('/entries', { token: A.token })).data.activity.filter((a) => a.key === 'trip-g-0003' && a.action === 'update');
  assert.ok(act.some((a) => a.changes.some((c) => c.f === 'type' && c.from === 'loan' && c.to === 'payment')));
});

test('group: har bande ne kitna lagaya, filter, aur "aap shamil nahi"', () => {
  const M = ['ab', 'az', 'bi', 'zb'];
  const rows = [
    { _id: '1', type: 'expense', amount: 5000, paidBy: 'ab', shares: { ab: 1250, az: 1250, bi: 1250, zb: 1250 }, date: '2026-12-11' },
    { _id: '2', type: 'expense', amount: 2590, paidBy: 'ab', shares: { ab: 647.5, az: 647.5, bi: 647.5, zb: 647.5 }, date: '2026-12-11' },
    { _id: '3', type: 'expense', amount: 1500, paidBy: 'ab', shares: { ab: 500, bi: 500, zb: 500 }, date: '2026-12-11' },
    { _id: '4', type: 'loan', amount: 5000, from: 'bi', to: 'az', date: '2026-12-11' },
    { _id: '5', type: 'payment', amount: 1000, from: 'zb', to: 'ab', date: '2026-12-11' },
  ];
  const st = groupStats(rows, M);
  assert.deepEqual([st.ab.paid, st.ab.share, st.ab.got, st.ab.net], [9090, 2397.5, 1000, 5692.5]);
  assert.deepEqual([st.az.paid, st.az.share, st.az.got, st.az.net], [0, 1897.5, 5000, -6897.5]);
  assert.deepEqual([st.bi.gave, st.bi.net], [5000, 2602.5]);
  assert.equal(st.zb.net, -1397.5);
  assert.equal(Math.round(Object.values(st).reduce((s, x) => s + x.net, 0) * 100), 0); // sab ka jama barabar
  // Shamil kaun
  assert.deepEqual(groupPeopleOf(rows[2]).sort(), ['ab', 'bi', 'zb']);
  assert.equal(groupPeopleOf(rows[2]).includes('az'), false);
  // Filter: jin mein main (az) hoon / nahi
  assert.deepEqual(rows.filter((e) => groupMatch(e, { people: ['az'] })).map((e) => e._id), ['1', '2', '4']);
  assert.deepEqual(rows.filter((e) => groupMatch(e, { notMe: 'az' })).map((e) => e._id), ['3', '5']);
  // Abdullah ne mere (az) liye kitna diya
  const f = { payers: ['ab'], fors: ['az'] };
  const hit = rows.filter((e) => groupMatch(e, f));
  assert.deepEqual(hit.map((e) => e._id), ['1', '2']);
  assert.equal(groupFilterSum(hit, f).forSum, 1897.5);
  // 2 log chune (koi bhi): Bilal ya Zabih ke liye
  const g2 = { fors: ['bi', 'zb'] };
  assert.deepEqual(rows.filter((e) => groupMatch(e, g2)).map((e) => e._id), ['1', '2', '3']);
  // Sirf len-den / qarz
  assert.deepEqual(rows.filter((e) => groupMatch(e, { kind: 'money' })).map((e) => e._id), ['4', '5']);
  // Apna hissa "kisi ke liye" nahi ginta
  assert.equal(rows.filter((e) => groupMatch(e, { payers: ['ab'], fors: ['ab'] })).length, 0);
});

test('activity: qisam aur (group mein) kis ko diye ki tabdeeli dikhe', () => {
  const ch = diff({ type: 'loan', amount: 10, from: 'a', to: 'b' }, { type: 'payment', amount: 10, from: 'a', to: 'c' }, ['a', 'b', 'c']);
  assert.ok(ch.some((c) => c.f === 'type'));
  assert.ok(ch.some((c) => c.f === 'to' && c.to === 'c'));
  const pair = diff({ type: 'loan', amount: 10, from: 'a', to: 'b' }, { type: 'loan', amount: 12, from: 'a', to: 'b' }, ['a', 'b']);
  assert.equal(pair.some((c) => c.f === 'type' || c.f === 'to'), false);
});
