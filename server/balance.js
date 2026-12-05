// Khate ka bana hua hisaab, paison (poore number) mein, aur thora thora (incremental) update.
// Wohi hisaab jo ledger.js (computeLedger / groupLedger) deta hai, lekin har nayi entry par saari
// purani entries dobara nahi jodni parti:
//  - Do logon ka khata: khule qarz ki line (FIFO). Nayi entry aakhir mein aaye (aaj ki) to sirf woh jodo.
//  - Group: har jodi ka jama-tafreeq. Tarteeb se farq nahi parta, is liye har tabdeeli seedhi jod/ghata do.
import { other, ROUND_OFF } from './ledger.js';
const ROUND_P = ROUND_OFF * 100; // paise

export const BAL_V = 3; // shakal badle to barhao: purana save hua hisaab khud dobara banega
const P = (v) => Math.round(Number(v || 0) * 100);
const R = (p) => p / 100;

/* ---------------- do logon ka khata ---------------- */
// computeLedger jaisa: kaun kis ka kitna qarzdaar (paise)
function pairDebt(e, people) {
  if (e.type === 'expense') {
    const debtor = other(e.paidBy, people);
    return { debtor, creditor: e.paidBy, amt: P(e.shares?.[debtor]) };
  }
  return { debtor: e.to, creditor: e.from, amt: P(e.amount) };
}
// Tarteeb: tareekh + time, phir kab likha gaya (computeLedger wali)
export function keyOf(e) { return [`${e.date} ${e.time || ''}`, new Date(e.createdAt || e.date).getTime()]; }
const cmp = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);

function pairApply(st, e, people) {
  const { debtor, creditor, amt } = pairDebt(e, people);
  const k = keyOf(e);
  if (!st.last || cmp(k, st.last) > 0) st.last = k;
  if (!(amt > 0)) return;
  let rem = amt;
  for (const due of st.open) { // pehle purana ulta qarz khatam (sab se purana pehle)
    if (rem <= 0) break;
    if (due.rem <= 0 || due.debtor !== creditor || due.creditor !== debtor) continue;
    const take = Math.min(due.rem, rem);
    due.rem -= take; rem -= take;
  }
  st.open = st.open.filter((d) => d.rem > 0);
  if (rem > 0) st.open.push({ id: String(e._id), m: String(e.date).slice(0, 7), debtor, creditor, rem });
  // Payment ke baad 1 rupay se kam bacha = hisaab barabar (ledger.js jaisa)
  if (e.type === 'payment') { const left = st.open.reduce((s, d) => s + d.rem, 0); if (left > 0 && left < ROUND_P) st.open = []; }
}
function pairSummary(st) {
  const sum = st.open.reduce((s, d) => s + d.rem, 0);
  const first = st.open.find((d) => d.rem > 0);
  const balance = sum > 0 && first ? { from: first.debtor, to: first.creditor, amount: R(sum) } : { from: null, to: null, amount: 0 };
  const dues = new Map();
  for (const d of st.open) {
    const x = dues.get(d.m) || { m: d.m, from: d.debtor, to: d.creditor, p: 0 };
    x.p += d.rem; dues.set(d.m, x);
  }
  return {
    v: BAL_V, kind: 'pair', open: st.open, last: st.last, balance,
    dues: [...dues.values()].sort((a, b) => a.m.localeCompare(b.m)).map(({ p, ...x }) => ({ ...x, amount: R(p) })),
  };
}

/* ---------------- group ---------------- */
// Har entry: kaun kis ka kitna qarzdaar (groupLedger jaisa)
function groupDebts(e) {
  const out = [];
  if (e.type === 'expense') {
    for (const [d, v] of Object.entries(e.shares || {})) { const p = P(v); if (d !== e.paidBy && p > 0) out.push([d, e.paidBy, p]); }
  } else if (e.from && e.to && e.from !== e.to) { const p = P(e.amount); if (p > 0) out.push([e.to, e.from, p]); }
  return out;
}
// sums["a|b"] (a < b): musbat = a, b ka qarzdaar; manfi = b, a ka
function groupApply(st, e, sign) {
  for (const [debtor, creditor, p] of groupDebts(e)) {
    const [a, b] = [debtor, creditor].sort();
    const k = a + '|' + b;
    st.sums[k] = (st.sums[k] || 0) + sign * (debtor === a ? p : -p);
    if (!st.sums[k]) delete st.sums[k];
  }
}
function groupSummary(st, members) {
  const pairs = [];
  for (const [k, s] of Object.entries(st.sums)) {
    if (Math.abs(s) < ROUND_P) continue; // 1 rupay se kam = barabar
    const [a, b] = k.split('|');
    pairs.push(s > 0 ? { from: a, to: b, amount: R(s) } : { from: b, to: a, amount: R(-s) });
  }
  const net = Object.fromEntries((members || []).map((m) => [m, 0]));
  for (const x of pairs) { net[x.to] = R(P(net[x.to] || 0) + P(x.amount)); net[x.from] = R(P(net[x.from] || 0) - P(x.amount)); }
  return { v: BAL_V, kind: 'group', sums: st.sums, pairs, net };
}

/* ---------------- bahar ---------------- */
export function summaryFromRows(rows, members, group) {
  if (group) {
    const st = { sums: {} };
    for (const e of rows) groupApply(st, e, 1);
    return groupSummary(st, members);
  }
  const st = { open: [], last: null };
  for (const e of [...rows].sort((a, b) => cmp(keyOf(a), keyOf(b)))) pairApply(st, e, members);
  return pairSummary(st);
}

// Hisaab par asar dalne wale fields; inke siwa kuch badla (masalan confirm, note) to hisaab wohi
const MONEYISH = ['type', 'amount', 'shares', 'paidBy', 'from', 'to', 'date', 'time'];
const same = (a, b) => MONEYISH.every((f) => JSON.stringify(a?.[f] ?? null) === JSON.stringify(b?.[f] ?? null));

// Ek tabdeeli ke baad naya hisaab. null = thora thora nahi ho sakta (poora dobara banao).
export function applyChange(prev, action, before, after, members, group) {
  if (!prev || prev.v !== BAL_V || prev.kind !== (group ? 'group' : 'pair')) return null;
  const copy = JSON.parse(JSON.stringify(prev));
  if (action === 'update' && same(before, after)) return copy; // sirf note / confirm waghera
  if (group) {
    const st = { sums: copy.sums || {} };
    if (before && action !== 'create') groupApply(st, before, -1);
    if (after && action !== 'delete') groupApply(st, after, 1);
    return groupSummary(st, members);
  }
  // Do logon ka khata: sirf nayi entry jo sab se aakhir mein aaye (FIFO ki tarteeb na toote)
  if (action !== 'create' || !after) return null;
  if (copy.last && cmp(keyOf(after), copy.last) < 0) return null; // purani tareekh ki entry
  const st = { open: copy.open || [], last: copy.last };
  pairApply(st, after, members);
  return pairSummary(st);
}
