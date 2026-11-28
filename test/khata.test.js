// Kai doston ke khate: request, QR, link, aur ek khate ka data doosre ko na dikhe
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3998;
const B = `http://localhost:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-khata-'));
let srv;
const cred = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function call(p, { token, body, method } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { 'x-khata-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
let A, D, Bl;
before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, MONGODB_URI: '', DATA_DIR: dir, GOOGLE_FAKE: '1', PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  A = (await call('/login', { body: { user: 'aizaz', pin: '6241' } })).data;
  D = (await call('/login', { body: { user: 'abdullah', pin: '2120' } })).data;
  Bl = (await call('/auth/google', { body: { credential: cred({ sub: 'gk1', email: 'bk@x.com', name: 'Bilal' }) } })).data;
});
after(() => { srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('purana khata: bina khataId wali entry purane khate mein', async () => {
  const r = await call('/entries', { token: A.token, body: { type: 'expense', amount: 1000, paidBy: 'aizaz', split: 'half', clientId: 'old-client-0001' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.khataId, 'k_legacy');
  const e = await call('/entries', { token: D.token });
  assert.deepEqual(e.data.khatas.map((k) => k.id), ['k_legacy']);
});

test('username request, qabool, aur alag khata', async () => {
  const req = await call('/khatas/request', { token: Bl.token, body: { username: '@aizaz' } });
  assert.equal(req.data.sent, true);
  const inc = (await call('/entries', { token: A.token })).data.requests.incoming;
  assert.equal(inc.length, 1);
  const acc = await call(`/khatas/requests/${inc[0].id}/accept`, { token: A.token, body: {} });
  const kid = acc.data.khata.id;
  assert.equal(acc.data.created, true);
  const add = await call('/entries', { token: Bl.token, body: { khataId: kid, type: 'payment', amount: 500, from: Bl.me, clientId: 'bilal-pay-0001' } });
  assert.equal(add.status, 201);
  // Abdullah ko Bilal wala khata ya entry nazar na aaye
  const d = (await call('/entries', { token: D.token })).data;
  assert.equal(d.rows.some((r) => r.clientId === 'bilal-pay-0001'), false);
  assert.equal((await call('/entries', { token: D.token, body: { khataId: kid, type: 'payment', amount: 1, from: 'abdullah' } })).status, 403);
  // Aizaz ko dono khate
  const a = (await call('/entries', { token: A.token })).data;
  assert.equal(a.khatas.length, 2);
  // Tasdeeq sirf lene wala
  const id = a.rows.find((r) => r.clientId === 'bilal-pay-0001')._id;
  assert.equal((await call(`/entries/${id}/confirm`, { token: Bl.token, body: {} })).status, 403);
  assert.equal((await call(`/entries/${id}/confirm`, { token: A.token, body: {} })).status, 200);
});

test('QR se foran khata; purana / ghalat QR nahi chalta', async () => {
  const qr = (await call('/khatas/qr', { token: D.token })).data.code;
  const j = await call('/khatas/join', { token: Bl.token, body: { code: qr } });
  assert.equal(j.data.khata.other.id, 'abdullah');
  assert.equal((await call('/khatas/join', { token: Bl.token, body: { code: qr.slice(0, -1) + (qr.endsWith('0') ? '1' : '0') } })).status, 400);
  assert.equal((await call('/khatas/join', { token: D.token, body: { code: qr } })).status, 400); // apna hi QR
});

test('WhatsApp link: kholne wala haan kare to khata', async () => {
  const g = (await call('/auth/guest', { method: 'POST' })).data;
  const link = (await call('/khatas/link', { token: A.token, body: {} })).data;
  const code = new URL(link.url).searchParams.get('k');
  const info = await call('/khatas/link/info', { token: g.token, body: { code } });
  assert.equal(info.data.from.id, 'aizaz');
  const ok = await call('/khatas/link/accept', { token: g.token, body: { code } });
  assert.equal(ok.data.khata.other.id, 'aizaz');
  assert.equal((await call('/entries', { token: A.token })).data.khatas.length, 3);
});

test('nickname sirf mere liye', async () => {
  const a = (await call('/entries', { token: A.token })).data;
  const k = a.khatas.find((x) => x.other.id === Bl.me);
  const n = await call(`/khatas/${k.id}/nickname`, { token: A.token, method: 'PUT', body: { nickname: 'Bilu' } });
  assert.equal(n.data.nickname, 'Bilu');
  const b = (await call('/entries', { token: Bl.token })).data;
  assert.equal(b.khatas.find((x) => x.id === k.id).nickname, '');
});

test('group: dawat, sirf-naam wala, kharcha baant, jodi-wise hisaab, link se naam ki jagah', async () => {
  const g = await call('/groups', { token: A.token, body: { name: 'Trip', invite: ['abdullah', Bl.me] } });
  const gid = g.data.khata.id;
  for (const t of [D.token, Bl.token]) {
    const inv = (await call('/entries', { token: t })).data.requests.incoming.find((r) => r.group?.id === gid);
    await call(`/khatas/requests/${inv.id}/accept`, { token: t, body: {} });
  }
  const gh = (await call(`/groups/${gid}/ghost`, { token: A.token, body: { name: 'Usman' } })).data.people.find((p) => p.ghost).id;
  assert.equal((await call(`/groups/${gid}/ghost`, { token: D.token, body: { name: 'X' } })).status, 403); // sirf admin
  const e = await call('/entries', { token: A.token, body: { khataId: gid, type: 'expense', amount: 1200, paidBy: 'aizaz', shares: { aizaz: 300, abdullah: 300, [Bl.me]: 300, [gh]: 300 }, clientId: 'grp-exp-0001' } });
  assert.equal(e.status, 201);
  assert.equal((await call('/entries', { token: A.token, body: { khataId: gid, type: 'expense', amount: 100, paidBy: 'aizaz', shares: { aizaz: 10 } } })).status, 400);
  // Abdullah khud likhe ke Aizaz ko diye -> Aizaz ki tasdeeq baqi; Aizaz khud likhe "mujhe mile" -> pakki
  const p1 = await call('/entries', { token: D.token, body: { khataId: gid, type: 'payment', amount: 300, from: 'abdullah', to: 'aizaz', clientId: 'grp-pay-0001' } });
  assert.equal(p1.data.confirmedAt ?? null, null);
  const p2 = await call('/entries', { token: A.token, body: { khataId: gid, type: 'payment', amount: 100, from: Bl.me, to: 'aizaz', clientId: 'grp-pay-0002' } });
  assert.ok(p2.data.confirmedAt);
  // Abdullah ab barabar: group chhor sakta hai; Bilal nahi
  assert.equal((await call(`/groups/${gid}/leave`, { token: Bl.token, body: {} })).status, 400);
  // Usman ka link: naya banda us ki jagah
  const U = (await call('/auth/google', { body: { credential: cred({ sub: 'gk-u', email: 'u@x.com', name: 'Usman K' }) } })).data;
  const code = new URL((await call(`/groups/${gid}/link`, { token: A.token, body: { ghost: gh } })).data.url).searchParams.get('k');
  const j = await call('/groups/join', { token: U.token, body: { code } });
  assert.equal(j.data.member, true);
  const row = (await call('/entries', { token: U.token })).data.rows.find((r) => r.clientId === 'grp-exp-0001');
  assert.equal(row.shares[U.me], 300);
  assert.equal(row.shares[gh], undefined);
  assert.equal((await call('/groups/join', { token: Bl.token, body: { code } })).status, 400); // link ek hi dafa
  // Group ka aam link: admin manzoori
  const Z = (await call('/auth/guest', { method: 'POST' })).data;
  const jc = new URL((await call(`/groups/${gid}/link`, { token: D.token, body: {} })).data.url).searchParams.get('k');
  assert.equal((await call('/groups/join', { token: Z.token, body: { code: jc } })).data.pending, true);
  assert.equal((await call('/entries', { token: Z.token })).data.rows.some((r) => r.khataId === gid), false);
  assert.equal((await call(`/groups/${gid}/pending/${Z.me}/approve`, { token: A.token, body: {} })).status, 200);
  assert.equal((await call('/entries', { token: Z.token })).data.rows.some((r) => r.khataId === gid), true);
});
