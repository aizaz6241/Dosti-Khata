// Money Manager ka hisaab: hafta, andaza, plan, emergency fund
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCoach, weekStart, dayName } from '../src/mine/coach.js';

const acc = [{ clientId: 'cash', name: 'Cash', currency: 'PKR', opening: 0 }, { clientId: 'ef', name: 'Bachat', currency: 'PKR', opening: 0, purpose: 'emergency' }];
const ex = (id, date, amount, category) => ({ clientId: id, type: 'expense', amount, accountId: 'cash', date, category });

test('hafta Peer se, aur pichle hafte ke utne hi din se muqabla', () => {
  assert.equal(weekStart('2026-11-29'), '2026-11-23'); // Itwaar -> Peer
  assert.equal(weekStart('2026-11-23'), '2026-11-23');
  const ptx = [ex('a', '2026-11-24', 1000, 'khana'), ex('b', '2026-11-17', 400, 'khana'), ex('c', '2026-11-22', 9000, 'khana')];
  const c = buildCoach({ mine: { accounts: acc, ptx, prefs: {} }, t: '2026-11-25' }); // Budh
  assert.equal(c.week.spent, 1000);
  assert.equal(c.week.prevSame, 400); // 22 Itwaar wala (9000) pichle hafte ke Budh ke baad tha: muqable mein nahi
  assert.equal(c.week.lastFull, 9400);
  assert.equal(c.week.change, 150);
});

test('andaza: pakka kharcha (kiraya) ek dafa, baqi raftar se; budget paar ka din', () => {
  const ptx = [];
  for (const m of ['08', '09', '10']) ptx.push(ex('r' + m, `2026-${m}-02`, 20000, 'ghar'), ex('k' + m, `2026-${m}-10`, 15000, 'khana'));
  ptx.push(ex('k11', '2026-11-05', 10000, 'khana')); // 10 din mein 10k = 1000/din; kiraya abhi nahi aaya
  const c = buildCoach({ mine: { accounts: acc, ptx, prefs: { budget: 40000 } }, t: '2026-11-10' });
  assert.deepEqual(c.fixed.map((f) => f.id), ['ghar']);
  assert.equal(c.month.fixedLeft, 20000);
  assert.equal(c.month.projected, 10000 + 1000 * 20 + 20000);
  assert.equal(c.month.projOver, 10000);
  assert.equal(c.month.safePerDay, 500); // (40k - 10k - 20k kiraya) / 20 din
  assert.equal(c.month.crossDate, '2026-11-20'); // 10k jagah, 1000 roz: 10 din baad
  assert.equal(dayName('2026-11-11', '2026-11-10'), 'kal');
});

test('plan aamdani se zyada kabhi nahi, aur emergency fund pehle', () => {
  const ptx = [];
  for (const m of ['08', '09', '10']) ptx.push({ clientId: 'i' + m, type: 'income', amount: 100000, accountId: 'cash', date: `2026-${m}-01`, category: 'salary' }, ex('s' + m, `2026-${m}-05`, 60000, 'sauda'));
  const c = buildCoach({ mine: { accounts: acc, ptx, prefs: {} }, iOwe: 30000, t: '2026-11-03' });
  const p = c.plan;
  assert.equal(p.income, 100000);
  assert.equal(p.needs + p.debt + p.emergency + p.save + p.invest + p.wants, 100000);
  assert.equal(p.debt, 15000);
  assert.ok(p.emergency > 0 && p.invest === 0); // fund khaali: invest abhi nahi
  assert.equal(c.ef.target, 360000);
});

test('khaton ka hissa kharche mein, adaigi kharche mein nahi', () => {
  const spend = [{ date: '2026-11-04', amount: 500, category: 'khana', khata: true }];
  const ptx = [{ clientId: 'k-x', type: 'khata_out', amount: 5000, accountId: 'cash', date: '2026-11-04', synthetic: true }];
  const c = buildCoach({ mine: { accounts: acc, ptx, prefs: {} }, spend, t: '2026-11-05' });
  assert.equal(c.month.spent, 500);
});
