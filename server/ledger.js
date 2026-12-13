// Hisaab engine.
// Har entry ek "qarz" banati hai (kaun kis ko kitna dega).
// Naya qarz pehle ulti taraf ke purane qarz ko (sab se purana pehle) khatam karta hai.
// Jo bach jaye woh naya khula qarz ban jata hai. Is tarah:
//  - payment purane kharchon ko tick karti hai (FIFO)
//  - zyada payment "advance" ban jati hai
//  - ek din ka kharcha doosre din ke ulte kharche se adjust ho jata hai

const round = (n) => Math.round(n * 100) / 100;
// Is se kam bacha hua hisaab (payment ke baad) barabar samjha jata hai: paise ka farq, rupay ka nahi
export const ROUND_OFF = 1;

export function other(p, people) {
  return p === people[0] ? people[1] : people[0];
}

// Tarteeb: pehle tareekh, phir time, phir kab likha gaya
function sortKey(e) {
  return [`${e.date} ${e.time || ''}`, new Date(e.createdAt || e.date).getTime()];
}

export function computeLedger(entries, people) {
  const list = [...entries].sort((a, b) => {
    const [a1, a2] = sortKey(a);
    const [b1, b2] = sortKey(b);
    return a1 < b1 ? -1 : a1 > b1 ? 1 : a2 - b2;
  });

  const open = []; // { id, debtor, creditor, remaining }
  const info = new Map();

  for (const e of list) {
    const id = String(e._id);
    let debtor, creditor, amount;

    if (e.type === 'expense') {
      creditor = e.paidBy;
      debtor = other(e.paidBy, people);
      amount = round(Number(e.shares?.[debtor] || 0));
    } else {
      // payment ya qarz: from -> to. "to" ab "from" ka utna qarzdaar hai.
      creditor = e.from;
      debtor = e.to;
      amount = round(Number(e.amount));
    }

    const rec = { owed: amount, debtor, creditor, settled: 0, links: [], applied: [] };
    info.set(id, rec);
    if (amount <= 0) continue;

    let remaining = amount;
    for (const due of open) {
      if (remaining <= 0) break;
      if (due.remaining <= 0) continue;
      if (due.debtor !== creditor || due.creditor !== debtor) continue;
      const take = round(Math.min(due.remaining, remaining));
      due.remaining = round(due.remaining - take);
      remaining = round(remaining - take);
      const dueRec = info.get(due.id);
      dueRec.settled = round(dueRec.settled + take);
      dueRec.links.push({ id, amount: take });
      rec.applied.push({ id: due.id, amount: take });
    }
    if (remaining > 0) open.push({ id, debtor, creditor, remaining });

    // Payment ke baad poora hisaab 1 rupay se kam reh jaye (aadhe rupay waghera ki wajah se)
    // to hisaab barabar: na "Rs 1 advance", na "Rs 1 dene hain". (balance.js mein bhi yahi qaida)
    if (e.type === 'payment') {
      const left = open.reduce((s, d) => s + d.remaining, 0);
      if (left > 0 && left < ROUND_OFF) {
        for (const d of open) {
          if (d.remaining <= 0) continue;
          const r = info.get(d.id);
          r.settled = round(r.settled + d.remaining);
          if (d.id !== id) { r.links.push({ id, amount: d.remaining, roundOff: true }); rec.applied.push({ id: d.id, amount: d.remaining, roundOff: true }); }
          d.remaining = 0;
        }
      }
    }
  }

  // Balance: abhi kaun kis ko kitna dega
  let balance = { from: null, to: null, amount: 0 };
  const sum = open.reduce((s, d) => s + d.remaining, 0);
  if (sum > 0.004) {
    const d = open.find((x) => x.remaining > 0);
    balance = { from: d.debtor, to: d.creditor, amount: round(sum) };
  }

  const remainingById = new Map(open.map((d) => [d.id, d.remaining]));

  const out = list.map((e) => {
    const id = String(e._id);
    const r = info.get(id);
    const left = round(remainingById.get(id) || 0);
    let status;
    if (e.type === 'expense' || e.type === 'loan') {
      if (r.owed <= 0) status = 'personal';
      else if (left <= 0) status = 'clear';
      else if (left < r.owed) status = 'partial';
      else status = 'pending';
    } else {
      const usedOnOld = round(r.applied.reduce((s, a) => s + a.amount, 0));
      if (left <= 0) status = 'used';
      else status = usedOnOld > 0 ? 'advance-partial' : 'advance';
    }
    return {
      ...e,
      _id: id,
      calc: {
        debtor: r.debtor,
        creditor: r.creditor,
        owed: r.owed,
        left, // abhi tak khula hissa (kharcha: baqi qarz, payment: advance)
        settledBy: r.links, // kis entry ne ise clear kiya
        cleared: r.applied, // is entry ne kin purani entries ko clear kiya
        status,
      },
    };
  });

  return { entries: out.reverse(), balance };
}

export function monthStats(entries, people, monthKey) {
  // Sirf aapas ka len-den: kis ne doosre ke liye kitna diya, kis ne kitni payment bheji.
  // Poora bill nahi gina jata, sirf doosre ka hissa.
  const inMonth = entries.filter((e) => String(e.date).slice(0, 7) === monthKey);
  const zero = () => Object.fromEntries(people.map((p) => [p, 0]));
  const stats = { month: monthKey, count: 0, total: 0, forOther: zero(), sent: zero(), lent: zero(), categories: {}, days: {} };
  for (const e of inMonth) {
    const day = String(e.date).slice(0, 10);
    if (e.type === 'expense') {
      const debtor = other(e.paidBy, people);
      const v = round(Number(e.shares?.[debtor] || 0));
      if (v <= 0) continue;
      stats.count++;
      stats.total = round(stats.total + v);
      stats.forOther[e.paidBy] = round(stats.forOther[e.paidBy] + v);
      const c = e.category || 'other';
      stats.categories[c] = round((stats.categories[c] || 0) + v);
      stats.days[day] = round((stats.days[day] || 0) + v);
    } else if (e.type === 'loan') {
      stats.lent[e.from] = round(stats.lent[e.from] + e.amount);
    } else {
      stats.sent[e.from] = round(stats.sent[e.from] + e.amount);
    }
  }
  return stats;
}

// Purane mahinon (monthKey se pehle) ka jo hissa abhi tak baqi hai.
// computeLedger ka natija do. Wapas: { from, to, amount }
export function dueBefore(ledger, monthKey) {
  let from = null, to = null, amount = 0;
  for (const e of ledger.entries) {
    if (String(e.date).slice(0, 7) >= monthKey) continue;
    if (e.calc.left > 0) {
      from = e.calc.debtor; to = e.calc.creditor;
      amount = round(amount + e.calc.left);
    }
  }
  return { from, to, amount };
}

// Group khata: har do logon ka alag hisaab (jis ka karz hai usi ko dena). Koi "seedha hisaab" nahi.
// Kharcha: jis ne diya woh har us bande ka lene wala jis ka hissa hai. Payment: from -> to.
export function groupLedger(entries, members) {
  const pairs = new Map(); // "a|b" -> rows (do logon wali shakal)
  const add = (a, b, row) => { const k = [a, b].sort().join('|'); if (!pairs.has(k)) pairs.set(k, []); pairs.get(k).push(row); };
  for (const e of entries) {
    if (e.type === 'expense') {
      for (const [d, v] of Object.entries(e.shares || {})) {
        const share = round(Number(v) || 0);
        if (d === e.paidBy || !(share > 0)) continue;
        add(e.paidBy, d, { ...e, _id: `${e._id}:${d}`, shares: { [d]: share, [e.paidBy]: 0 } });
      }
    } else if (e.from && e.to && e.from !== e.to) add(e.from, e.to, e);
  }
  const out = [];
  for (const [k, rows] of pairs) {
    const ids = k.split('|');
    const b = computeLedger(rows, ids).balance;
    if (b.amount >= ROUND_OFF) out.push(b); // { from (dene wala), to (lene wala), amount }; 1 rupay se kam = barabar
  }
  const net = Object.fromEntries((members || []).map((m) => [m, 0]));
  for (const b of out) { net[b.to] = round((net[b.to] || 0) + b.amount); net[b.from] = round((net[b.from] || 0) - b.amount); }
  return { pairs: out, net };
}
// Mere liye: kis se kitna lena, kis ko kitna dena
export function myGroupView(gl, me) {
  const lene = gl.pairs.filter((b) => b.to === me).reduce((s, b) => s + b.amount, 0);
  const dene = gl.pairs.filter((b) => b.from === me).reduce((s, b) => s + b.amount, 0);
  return { lene: round(lene), dene: round(dene), withMe: gl.pairs.filter((b) => b.to === me || b.from === me) };
}

// ---------------- Group: har bande ka hisaab aur filter ----------------
// Har member ne kitna lagaya: kharchon mein apni jeb se (paid), us ka apna hissa (share),
// haath se diye/liye (gave/got: payment + qarz), aur aakhir mein lena/dena (net, groupLedger se).
export function groupStats(entries, members, gl) {
  const z = () => ({ paid: 0, share: 0, gave: 0, got: 0, count: 0 });
  const st = Object.fromEntries((members || []).map((m) => [m, z()]));
  const at = (id) => (st[id] ||= z());
  for (const e of entries || []) {
    if (e.type === 'expense') {
      const p = at(e.paidBy); p.paid = round(p.paid + (Number(e.amount) || 0)); p.count++;
      for (const [id, v] of Object.entries(e.shares || {})) { const n = round(Number(v) || 0); if (n > 0) { const x = at(id); x.share = round(x.share + n); if (id !== e.paidBy) x.count++; } }
    } else if (e.from && e.to && e.from !== e.to) {
      const a = Number(e.amount) || 0;
      const f = at(e.from); f.gave = round(f.gave + a); f.count++;
      const t = at(e.to); t.got = round(t.got + a); t.count++;
    }
  }
  const net = (gl || groupLedger(entries, members)).net;
  for (const [id, x] of Object.entries(st)) x.net = round(net[id] || 0);
  return st;
}

// Entry mein kaun kaun shamil (jis par asar ho): diya, hissa, ya len-den ke dono taraf
export function groupPeopleOf(e) {
  if (e.type === 'expense') return [...new Set([e.paidBy, ...Object.entries(e.shares || {}).filter(([, v]) => Number(v) > 0).map(([id]) => id)].filter(Boolean))];
  return [e.from, e.to].filter(Boolean);
}
// Kis kis ke liye (jin ka hissa / jin ko mile)
export function groupForOf(e) {
  if (e.type === 'expense') return Object.entries(e.shares || {}).filter(([, v]) => Number(v) > 0).map(([id]) => id);
  return e.to ? [e.to] : [];
}
export function groupPayerOf(e) { return e.type === 'expense' ? e.paidBy : e.from; }

// Filter: payers = "kis ne diye" (koi bhi), fors = "kis ke liye / kis ko" (koi bhi), people = jin mein shamil (koi bhi),
// kind: 'all' | 'expense' | 'money' (payment + qarz). Khaali list = koi rok nahi.
export function groupMatch(e, f = {}) {
  if (f.kind === 'expense' && e.type !== 'expense') return false;
  if (f.kind === 'money' && e.type === 'expense') return false;
  if (f.people?.length) { const ps = groupPeopleOf(e); if (!f.people.some((p) => ps.includes(p))) return false; }
  if (f.notMe && groupPeopleOf(e).includes(f.notMe)) return false;
  if (f.payers?.length && !f.payers.includes(groupPayerOf(e))) return false;
  if (f.fors?.length) {
    const fs = groupForOf(e).filter((x) => x !== groupPayerOf(e)); // apna hissa "kisi ke liye" nahi
    if (!f.fors.some((p) => fs.includes(p))) return false;
  }
  return true;
}
// Chuni hui entries ka jama: kul raqam, aur (fors chune hon to) un logon ke liye kitna gaya
export function groupFilterSum(list, f = {}) {
  let total = 0, forSum = 0;
  for (const e of list) {
    total = round(total + (Number(e.amount) || 0));
    if (!f.fors?.length) continue;
    const payer = groupPayerOf(e);
    if (e.type === 'expense') { for (const id of f.fors) if (id !== payer) forSum = round(forSum + (Number(e.shares?.[id]) || 0)); }
    else if (f.fors.includes(e.to)) forSum = round(forSum + (Number(e.amount) || 0));
  }
  return { count: list.length, total, forSum };
}
