// Jude hue devices: QR se jodna, 5 ki had, ek device hatana, baqi sab se log out
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3997;
const B = `http://localhost:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-dev-'));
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

let A; // pehla phone
test('Google login: token mein device, list mein ek device', async () => {
  const g = await call('/auth/google', { body: { credential: cred({ sub: 'dev-1', email: 'd@x.com', name: 'Dev' }), device: { model: 'Pixel 8', standalone: true } } });
  A = g.data.token;
  assert.equal(A.split('.').length, 4);
  const d = await call('/devices', { token: A });
  assert.equal(d.data.list.length, 1);
  assert.equal(d.data.list[0].current, true);
  assert.match(d.data.list[0].name, /Pixel 8/);
});

let Bt;
test('QR se naya device judta hai, QR dobara nahi chalta', async () => {
  const c = await call('/devices/link-code', { token: A, body: {} });
  assert.match(c.data.code, /^d\./);
  const l = await call('/auth/link', { body: { code: c.data.code } });
  assert.equal(l.status, 200);
  Bt = l.data.token;
  assert.equal((await call('/account', { token: Bt })).status, 200);
  assert.equal((await call('/auth/link', { body: { code: c.data.code } })).status, 400); // ek hi dafa
  const d = await call('/devices', { token: A });
  assert.equal(d.data.list.length, 2);
  const me = d.data.list.find((x) => x.current);
  assert.ok(me.events.some((e) => e.w === 'linked'));
});

test('ek device hatao to us ka token band', async () => {
  const d = await call('/devices', { token: A });
  const b = d.data.list.find((x) => !x.current);
  // B ka live connection khula ho (pehle yahan server gir jata tha: band connection par likhna)
  const tk = await call('/stream/ticket', { token: Bt, body: {} });
  const ac = new AbortController();
  const st = await fetch(`${B}/stream?s=${encodeURIComponent(tk.data.ticket)}`, { signal: ac.signal });
  assert.equal(st.status, 200);
  assert.equal((await call(`/devices/${b.id}/logout`, { token: A, body: {} })).status, 200);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await fetch(B + '/health')).status, 200); // server zinda
  ac.abort();
  assert.equal((await call('/account', { token: Bt })).status, 401);
  assert.equal((await call('/account', { token: A })).status, 200);
});

test('5 se zyada devices nahi', async () => {
  const toks = [];
  for (let i = 0; i < 4; i++) {
    const c = await call('/devices/link-code', { token: A, body: {} });
    const l = await call('/auth/link', { body: { code: c.data.code } });
    assert.equal(l.status, 200); toks.push(l.data.token);
  }
  assert.equal((await call('/devices', { token: A })).data.list.length, 5);
  assert.equal((await call('/devices/link-code', { token: A, body: {} })).status, 409);
  // baqi sab se log out: sirf A bacha, us ka naya token chalta hai
  const o = await call('/devices/logout-others', { token: A, body: {} });
  assert.equal(o.status, 200);
  for (const t of toks) assert.equal((await call('/account', { token: t })).status, 401);
  assert.equal((await call('/account', { token: A })).status, 401); // purana token bhi badal gaya
  A = o.data.token;
  assert.equal((await call('/devices', { token: A })).data.list.length, 1);
});

test('app lock bhool gaye: sirf apne Google se tasdeeq', async () => {
  assert.equal((await call('/account/verify-google', { token: A, body: { credential: cred({ sub: 'kisi-aur', email: 'z@x.com' }) } })).status, 403);
  assert.equal((await call('/account/verify-google', { token: A, body: { credential: cred({ sub: 'dev-1', email: 'd@x.com' }) } })).status, 200);
});

test('Google se 6th login: sab se purana device khud hat jata hai', async () => {
  for (let i = 0; i < 4; i++) {
    const c = await call('/devices/link-code', { token: A, body: {} });
    assert.equal((await call('/auth/link', { body: { code: c.data.code } })).status, 200);
  }
  const g = await call('/auth/google', { body: { credential: cred({ sub: 'dev-1', email: 'd@x.com' }) } });
  assert.equal(g.status, 200);
  assert.equal((await call('/devices', { token: g.data.token })).data.list.length, 5);
});
