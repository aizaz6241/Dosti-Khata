// Google login / bina login / purane accounts: server ko asal mein chala kar check
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3999;
const B = `http://localhost:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-auth-'));
let srv;
const cred = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function call(p, { token, body, method } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { 'x-khata-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, MONGODB_URI: '', DATA_DIR: dir, GOOGLE_FAKE: '1', PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/health')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('server start nahi hua');
});
after(() => { srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('purana account PIN se khulta hai aur khata member hai', async () => {
  const r = await call('/login', { body: { user: 'aizaz', pin: '6241' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.profile.member, true);
  assert.equal(r.data.profile.username, 'aizaz');
});

test('bina login: naya account, dosti khata band, Mera Hisaab khula', async () => {
  const g = await call('/auth/guest', { method: 'POST' });
  assert.equal(g.status, 201);
  assert.equal(g.data.profile.guest, true);
  assert.equal(g.data.profile.member, false);
  const t = g.data.token;
  const e = await call('/entries', { token: t });
  assert.deepEqual(e.data.rows, []);
  assert.equal((await call('/entries', { token: t, body: { type: 'expense', amount: 10, paidBy: 'aizaz' } })).status, 403);
  assert.equal((await call('/me/hook', { token: t, body: {} })).status, 403);
  assert.equal((await call('/me/data', { token: t })).status, 200);
});

test('ek Google = ek account; doosre account se jodne par 409', async () => {
  const a = await call('/login', { body: { user: 'aizaz', pin: '6241' } });
  const link = await call('/account/google', { token: a.data.token, body: { credential: cred({ sub: 'g1', email: 'a@x.com' }) } });
  assert.equal(link.data.google, true);
  // Google login ab purana aizaz account kholta hai
  const gl = await call('/auth/google', { body: { credential: cred({ sub: 'g1', email: 'a@x.com' }) } });
  assert.equal(gl.data.me, 'aizaz');
  assert.equal(gl.data.created, false);
  // Mehmaan wahi Google jodne ki koshish kare
  const g = await call('/auth/guest', { method: 'POST' });
  const c = await call('/account/google', { token: g.data.token, body: { credential: cred({ sub: 'g1', email: 'a@x.com' }) } });
  assert.equal(c.status, 409);
  assert.equal(c.data.conflict, true);
});

test('naya Google = naya account; username unique', async () => {
  const n = await call('/auth/google', { body: { credential: cred({ sub: 'g2', email: 'b@x.com', name: 'Bilal' }) } });
  assert.equal(n.status, 201);
  assert.equal(n.data.profile.name, 'Bilal');
  const t = n.data.token;
  assert.equal((await call('/account/username', { token: t, body: { username: 'abdullah' } })).status, 409);
  assert.equal((await call('/account/username', { token: t, body: { username: '9x' } })).status, 400);
  const ok = await call('/account/username', { token: t, body: { username: '@Bilal_K' } });
  assert.equal(ok.data.username, 'bilal_k');
  assert.equal((await call('/pin', { token: t, body: { oldPin: '1', newPin: '2' } })).status, 400);
});

test('ghalat Google credential', async () => {
  assert.equal((await call('/auth/google', { body: { credential: 'kuch-bhi' } })).status, 401);
});

test('ghalti se bana khaali Google account: purane account se jodne par Google wahan aa jata hai', async () => {
  const n = await call('/auth/google', { body: { credential: cred({ sub: 'g3', email: 'ab@x.com', name: 'Abdullah' }) } });
  assert.equal(n.status, 201);
  const old = await call('/login', { body: { user: 'abdullah', pin: '2120' } });
  const link = await call('/account/google', { token: old.data.token, body: { credential: cred({ sub: 'g3', email: 'ab@x.com' }) } });
  assert.equal(link.status, 200);
  assert.equal(link.data.id, 'abdullah');
  const again = await call('/auth/google', { body: { credential: cred({ sub: 'g3', email: 'ab@x.com' }) } });
  assert.equal(again.data.me, 'abdullah');
  assert.equal((await call('/account', { token: n.data.token })).status, 401); // khaali account khatam
});

test('jis naye account mein data ho woh Google nahi chhorta', async () => {
  const n = await call('/auth/google', { body: { credential: cred({ sub: 'g4', email: 'z@x.com' }) } });
  await call('/me/accounts', { token: n.data.token, body: { name: 'Cash', kind: 'cash', clientId: 'acc-test-1234' } });
  const g = await call('/auth/guest', { method: 'POST' });
  const c = await call('/account/google', { token: g.data.token, body: { credential: cred({ sub: 'g4', email: 'z@x.com' }) } });
  assert.equal(c.status, 409);
});

test('account delete: apna data mitta, token band, Google se naya account banta', async () => {
  const g = await call('/auth/google', { body: { credential: cred({ sub: 'del-1', email: 'del@x.com', name: 'Del Test' }) } });
  assert.ok(g.status === 200 || g.status === 201);
  const t = g.data.token;
  const acc = await call('/me/accounts', { token: t, body: { clientId: 'a-del', name: 'Cash', kind: 'cash', currency: 'PKR', opening: 100 } });
  assert.ok(acc.status < 300);
  assert.equal((await call('/account/delete', { token: t, body: { confirm: 'nahi' } })).status, 400);
  const d = await call('/account/delete', { token: t, body: { confirm: 'DELETE' } });
  assert.equal(d.status, 200);
  assert.equal((await call('/me/data', { token: t })).status, 401); // purana token band
  const g2 = await call('/auth/google', { body: { credential: cred({ sub: 'del-1', email: 'del@x.com', name: 'Del Test' }) } });
  assert.ok(g2.status === 200 || g2.status === 201);
  assert.notEqual(g2.data.profile.id, g.data.profile.id); // naya, khaali account
  const data = await call('/me/data', { token: g2.data.token });
  assert.equal(data.data.accounts.length, 0);
});

test('purana khaas account delete nahi hota', async () => {
  // aizaz se Google jud chuka (upar wala test): ab sirf Google se login
  assert.equal((await call('/login', { body: { user: 'aizaz', pin: '6241' } })).status, 403);
  const r = await call('/auth/google', { body: { credential: cred({ sub: 'g1', email: 'a@x.com' }) } });
  const d = await call('/account/delete', { token: r.data.token, body: { confirm: 'DELETE' } });
  assert.equal(d.status, 400);
});
