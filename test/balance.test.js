// Thora thora (incremental) hisaab = poora dobara jora hua hisaab = purana ledger.js. Bilkul barabar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLedger, groupLedger } from '../server/ledger.js';
import { summaryFromRows, applyChange } from '../server/balance.js';

// Chhota sa pakka random (har dafa wohi numbers)
function rng(seed) { let s = seed; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const money = (r) => Math.round(r() * 500000) / 100; // 0 - 5000 rupay, paise ke saath

function pairEntry(r, i, people) {
  const [a, b] = people;
  const date = `2026-${String(1 + Math.floor(r() * 11)).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}`;
  const base = { _id: 'e' + i, date, time: r() < 0.5 ? `${String(Math.floor(r() * 24)).padStart(2, '0')}:00` : undefined, createdAt: new Date(1.7e12 + i * 1000).toISOString() };
  const t = r();
  if (t < 0.6) { const amt = money(r); const payer = pick(r, people); const share = Math.round(amt * pick(r, [0, 0.5, 1, 0.3]) * 100) / 100; return { ...base, type: 'expense', amount: amt, paidBy: payer, shares: { [payer]: Math.round((amt - share) * 100) / 100, [payer === a ? b : a]: share } }; }
  const from = pick(r, people);
  return { ...base, type: t < 0.85 ? 'payment' : 'loan', amount: money(r), from, to: from === a ? b : a };
}

test('do logon ka khata: naya hisaab == computeLedger (balance aur mahinon ke baqi)', () => {
  const people = ['aizaz', 'abdullah'];
  for (let seed = 1; seed <= 40; seed++) {
    const r = rng(seed);
    const rows = Array.from({ length: 5 + Math.floor(r() * 60) }, (_, i) => pairEntry(r, i, people));
    const L = computeLedger(rows, people);
    const s = summaryFromRows(rows, people, false);
    assert.deepEqual(s.balance, L.balance, `seed ${seed}`);
    // Mahine ke hisaab se baqi = ledger ki khuli entries (left) jama
    const want = new Map();
    for (const e of L.entries) if (e.calc.left > 0) { const m = e.date.slice(0, 7); want.set(m, (want.get(m) || 0) + Math.round(e.calc.left * 100)); }
    assert.deepEqual(Object.fromEntries(s.dues.map((d) => [d.m, Math.round(d.amount * 100)])), Object.fromEntries(want), `seed ${seed}`);
  }
});

test('do logon ka khata: aakhir mein judti entries ek ek kar ke == poora dobara', () => {
  const people = ['aizaz', 'abdullah'];
  const r = rng(7);
  const rows = Array.from({ length: 80 }, (_, i) => pairEntry(r, i, people)).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).map((e, i) => ({ ...e, time: undefined, createdAt: new Date(1.7e12 + i * 1000).toISOString() }));
  let s = summaryFromRows([], people, false);
  for (let i = 0; i < rows.length; i++) {
    s = applyChange(s, 'create', null, rows[i], people, false);
    assert.ok(s, 'aakhir wali entry thori thori judni chahiye');
    assert.deepEqual(s, summaryFromRows(rows.slice(0, i + 1), people, false));
  }
  // Purani tareekh ki entry: thora thora nahi (null = poora dobara)
  assert.equal(applyChange(s, 'create', null, { ...rows[0], _id: 'old', createdAt: new Date(1.6e12).toISOString() }, people, false), null);
  // Mitana / raqam badalna: poora dobara; sirf note badla: wohi hisaab
  assert.equal(applyChange(s, 'delete', rows[3], null, people, false), null);
  assert.equal(applyChange(s, 'update', rows[3], { ...rows[3], amount: rows[3].amount + 1 }, people, false), null);
  assert.deepEqual(applyChange(s, 'update', rows[3], { ...rows[3], note: 'naya note', confirmedAt: 'x' }, people, false), s);
});

test('group: naya hisaab == groupLedger, aur banana / badalna / mitana thora thora', () => {
  const members = ['a', 'b', 'c', 'd'];
  for (let seed = 1; seed <= 25; seed++) {
    const r = rng(100 + seed);
    const rows = [];
    for (let i = 0; i < 40; i++) {
      if (r() < 0.65) {
        const amt = money(r); const payer = pick(r, members);
        const who = members.filter(() => r() < 0.7);
        const each = who.length ? Math.round((amt / who.length) * 100) / 100 : 0;
        rows.push({ _id: 'g' + i, date: '2026-10-01', type: 'expense', amount: amt, paidBy: payer, shares: Object.fromEntries(who.map((m) => [m, each])) });
      } else { const from = pick(r, members); rows.push({ _id: 'g' + i, date: '2026-10-02', type: 'payment', amount: money(r), from, to: pick(r, members) }); }
    }
    const G = groupLedger(rows, members);
    const sort = (l) => [...l].sort((x, y) => (x.from + x.to).localeCompare(y.from + y.to));
    const s = summaryFromRows(rows, members, true);
    assert.deepEqual(sort(s.pairs), sort(G.pairs), `seed ${seed}`);
    assert.deepEqual(s.net, G.net, `seed ${seed}`);
    // Thora thora: sab banao, kuch badlo, kuch mitao == bachi hui rows ka poora hisaab
    let inc = summaryFromRows([], members, true);
    for (const e of rows) inc = applyChange(inc, 'create', null, e, members, true);
    const live = new Map(rows.map((e) => [e._id, e]));
    for (const e of rows.slice(0, 10)) { const u = { ...e, amount: e.amount + 10, shares: e.shares ? { ...e.shares, a: (e.shares.a || 0) + 10 } : undefined }; inc = applyChange(inc, 'update', e, u, members, true); live.set(e._id, u); }
    for (const e of rows.slice(10, 15)) { inc = applyChange(inc, 'delete', live.get(e._id), null, members, true); live.delete(e._id); }
    const full = summaryFromRows([...live.values()], members, true);
    assert.deepEqual(sort(inc.pairs), sort(full.pairs), `seed ${seed}`);
    assert.deepEqual(inc.net, full.net, `seed ${seed}`);
  }
});
