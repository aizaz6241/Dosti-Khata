// Business payout ka option: sirf ijazat wale accounts
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3996;
const B = `http://localhost:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-pay-'));
let srv;
const cred = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function call(p, { token, body, method } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Safari/537', ...(token ? { 'x-khata-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, MONGODB_URI: '', DATA_DIR: dir, GOOGLE_FAKE: '1', PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/health')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('server start nahi hua');
});
after(() => { srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('Business payout: sirf ijazat wale; Aizaz username se option deta hai', async () => {
  const A = (await call('/login', { body: { user: 'aizaz', pin: '6241' } })).data;
  assert.equal(A.profile.payout, true);
  assert.equal(A.profile.owner, true);
  // naya dost (Google) — pehle option nahi
  const F = (await call('/auth/google', { body: { credential: cred({ sub: 'pay-1', email: 'p@x.com', name: 'Pay Dost' }) } })).data;
  assert.equal(F.profile.payout, false);
  assert.equal((await call('/me/hook', { token: F.token, body: { accountId: 'x' } })).status, 403); // key nahi bana sakta
  assert.equal((await call('/payout-access', { token: F.token })).status, 403); // sirf maalik
  await call('/account/username', { token: F.token, body: { username: 'paydost' } });
  const sr = await call('/payout-access/search?q=payd', { token: A.token });
  assert.ok(sr.data.list.some((u) => u.username === 'paydost')); // likhte hi naam
  assert.equal((await call('/payout-access/search?q=payd', { token: F.token })).status, 403);
  const g = await call('/payout-access', { token: A.token, body: { username: '@paydost' } });
  assert.equal(g.status, 200);
  assert.equal((await call('/account', { token: F.token })).data.payout, true);
  assert.equal((await call('/me/hook', { token: F.token, body: { accountId: 'x' } })).status, 400); // ab andar aa gaya (account chunna baqi)
  assert.equal((await call('/payout-access', { token: A.token })).data.list.length, 1);
  // Dost ki apni key se payout seedha us ke account mein (pehle sirf purane 2 accounts ki keys pehchani jati thin)
  assert.ok((await call('/me/accounts', { token: F.token, body: { clientId: 'acc-binance-1', name: 'Binance', kind: 'crypto', currency: 'USDT', opening: 0 } })).status < 300);
  const k = await call('/me/hook', { token: F.token, body: { accountId: 'acc-binance-1' } });
  assert.equal(k.status, 200);
  const pay = (body) => fetch(B + '/hook/payout', { method: 'POST', headers: { Authorization: 'Bearer ' + k.data.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const p1 = await pay({ id: 'bz_payout_t1', amount: 50, currency: 'USDT', date: '2026-11-29T23:20:00+05:00' });
  assert.equal(p1.status, 201);
  const mine = await call('/me/data', { token: F.token });
  assert.ok(JSON.stringify(mine.data).includes('payout-')); // dost ke Mera Hisaab mein aamdani
  assert.equal((await call(`/payout-access/${F.me}`, { token: A.token, method: 'DELETE' })).status, 200);
  assert.equal((await call('/me/hook', { token: F.token, body: { accountId: 'x' } })).status, 403);
  // Ijazat wapas: purani key se bhi payout band (pehle key ka nishan hone ki wajah se chalti rehti thi)
  assert.equal((await pay({ id: 'bz_payout_t2', amount: 10, currency: 'USDT' })).status, 403);
  // Jaali key: dobara bhi 401
  const fake = () => fetch(B + '/hook/payout', { method: 'POST', headers: { Authorization: 'Bearer dk_' + 'a'.repeat(48), 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal((await fake()).status, 401); assert.equal((await fake()).status, 401);
});
