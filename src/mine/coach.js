// Money Manager ka dimagh: saara hisaab phone par (server par koi bojh nahi, offline bhi chalta hai).
// AI sirf in numbers ko aasaan zabaan mein samjhata hai; koi raqam AI khud nahi banata.
import { t_ } from '../i18n.js';
import { rangeReport, addDays, daysBetween, toPKR, idOf } from '../../server/money.js';

// Har mahine lazmi (zaroori) kharche, aur un mein se jo har mahine ek dafa jate hain (kiraya, bill...)
export const ESSENTIAL = ['khana', 'sauda', 'ghar', 'bill', 'safar', 'petrol', 'dawai', 'taleem', 'family'];
export const FIXED_CANDIDATES = ['ghar', 'bill', 'taleem', 'family', 'online'];

const R = (n) => Math.round(Number(n) || 0);
const wd = (d) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = Peer
export const weekStart = (d) => addDays(d, -wd(d));
const monthKey = (d) => d.slice(0, 7);
const monthStart = (k) => `${k}-01`;
const monthEnd = (k) => { const [y, m] = k.split('-').map(Number); return `${k}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };
const prevMonthKey = (k, n = 1) => { const [y, m] = k.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); };
const sumOf = (o, ids) => ids.reduce((a, id) => a + (o[id] || 0), 0);

// Budget paar hone ka din: aaj se kitne din baad (raftar ke hisaab se)
function crossIn(left, perDay) {
  if (left <= 0) return 0;
  if (!(perDay > 0)) return null;
  return Math.ceil(left / perDay);
}

/**
 * Saara hisaab.
 * mine: { accounts, ptx, prefs }, spend: khaton mein mera hissa (sharedSpend), rates, balances,
 * owedToMe / iOwe (logon + khaton ka), t: aaj (YYYY-MM-DD)
 */
export function buildCoach({ mine, spend = [], rates = {}, balances = {}, owedToMe = 0, iOwe = 0, t }) {
  const accounts = mine.accounts || [];
  const ptx = mine.ptx || [];
  const prefs = mine.prefs || {};
  const budget = Number(prefs.budget) || 0;
  const catBudgets = prefs.catBudgets || {};
  const efMonths = [3, 6, 12].includes(Number(prefs.efMonths)) ? Number(prefs.efMonths) : 6;
  const saveGoal = Number(prefs.saveGoal) || 0;
  const report = (from, to) => rangeReport(ptx, accounts, from, to, rates, spend);

  // ---------- Hafta ----------
  const ws = weekStart(t);
  const dayN = wd(t); // aaj hafte ka kaunsa din (0 = Peer)
  const thisW = report(ws, t);
  const lastWSame = report(addDays(ws, -7), addDays(ws, -7 + dayN)); // pichle hafte ke utne hi din (insaaf se muqabla)
  const lastWFull = report(addDays(ws, -7), addDays(ws, -1));
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const f = addDays(ws, -7 * i);
    const to = i === 0 ? t : addDays(f, 6);
    const r = i === 0 ? thisW : report(f, to);
    weeks.push({ from: f, to, v: R(r.spent), now: i === 0 });
  }
  const full4 = weeks.slice(3, 7).map((w) => w.v);
  const avg4 = full4.length ? R(full4.reduce((a, b) => a + b, 0) / full4.length) : 0;
  const catIds = new Set([...Object.keys(thisW.byCat), ...Object.keys(lastWSame.byCat)]);
  const catDelta = [...catIds].map((id) => ({ id, now: R(thisW.byCat[id]), prev: R(lastWSame.byCat[id]) }))
    .map((c) => ({ ...c, diff: c.now - c.prev })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const week = {
    from: ws, to: addDays(ws, 6), day: dayN + 1,
    spent: R(thisW.spent), prevSame: R(lastWSame.spent), lastFull: R(lastWFull.spent), avg4,
    change: lastWSame.spent > 0 ? R(((thisW.spent - lastWSame.spent) / lastWSame.spent) * 100) : null,
    top: Object.entries(thisW.byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, v]) => ({ id, v: R(v) })),
    catDelta: catDelta.slice(0, 4), weeks,
  };

  // ---------- Pichle 3 poore mahine (aadat) ----------
  const mk = monthKey(t);
  const past = [1, 2, 3].map((n) => { const k = prevMonthKey(mk, n); return { k, r: report(monthStart(k), monthEnd(k)) }; });
  const active = past.filter((p) => p.r.spent > 0 || p.r.income > 0);
  const avg = (fn) => (active.length ? active.reduce((a, p) => a + fn(p.r), 0) / active.length : 0);
  const fixed = FIXED_CANDIDATES.map((id) => {
    const hits = past.filter((p) => (p.r.byCat[id] || 0) > 0);
    return hits.length >= 2 ? { id, avg: R(hits.reduce((a, p) => a + p.r.byCat[id], 0) / hits.length) } : null;
  }).filter(Boolean);
  const fixedIds = fixed.map((f) => f.id);

  // ---------- Is mahine ka andaza ----------
  const mFrom = monthStart(mk); const mTo = monthEnd(mk);
  const m = report(mFrom, t);
  const daysIn = daysBetween(mFrom, mTo);
  const dayIdx = daysBetween(mFrom, t);
  const daysLeft = daysIn - dayIdx;
  const fixedThis = sumOf(m.byCat, fixedIds);
  const fixedLeft = fixed.reduce((a, f) => a + Math.max(0, f.avg - (m.byCat[f.id] || 0)), 0); // jo pakke kharche abhi aane hain
  const varSpent = m.spent - fixedThis;
  const pastVarPerDay = active.length ? avg((r) => r.spent - sumOf(r.byCat, fixedIds)) / 30 : 0;
  // Shuru ke 3 din raftar dhoka deti hai: pichle mahinon ki aadat se mila do
  const varRate = dayIdx >= 7 || !pastVarPerDay ? varSpent / Math.max(1, dayIdx) : (varSpent + pastVarPerDay * (7 - dayIdx)) / 7;
  const projected = R(m.spent + varRate * daysLeft + fixedLeft);
  const month = {
    key: mk, from: mFrom, to: mTo, daysIn, dayIdx, daysLeft,
    spent: R(m.spent), income: R(m.income), budget, projected, fixedLeft: R(fixedLeft), varRate: R(varRate),
    byCat: m.byCat, byDay: m.byDay,
  };
  if (budget > 0) {
    const room = budget - m.spent - fixedLeft; // pakke kharche nikal kar jo bacha
    month.over = R(Math.max(0, m.spent - budget));
    month.projOver = R(Math.max(0, projected - budget));
    month.safePerDay = daysLeft > 0 ? Math.max(0, Math.floor(room / daysLeft)) : 0;
    // Pakke kharche (kiraya, bill) aate hi paar ho jayega? warna raftar se kis din
    month.fixedPush = m.spent < budget && room <= 0 && fixedLeft > 0;
    const n = m.spent >= budget || room <= 0 ? null : crossIn(room, varRate);
    month.crossDate = projected > budget && n != null ? addDays(t, n) : null; // kis din budget paar hoga
    month.pct = R((m.spent / budget) * 100);
  }
  month.cats = Object.entries(catBudgets).map(([id, lim]) => {
    const s = m.byCat[id] || 0;
    const isFixed = fixedIds.includes(id);
    const proj = isFixed ? Math.max(s, fixed.find((f) => f.id === id).avg) : s + (s / Math.max(1, dayIdx)) * daysLeft;
    const n = s >= lim ? null : crossIn(lim - s, s / Math.max(1, dayIdx)); // paar ho chuki to 'kab' ka sawal nahi
    return { id, lim: R(lim), spent: R(s), proj: R(proj), crossDate: !isFixed && proj > lim && n != null ? addDays(t, n) : null, pct: R((s / lim) * 100) };
  }).sort((a, b) => b.proj / b.lim - a.proj / a.lim);

  // ---------- Aamdani, bachat, emergency fund, qarz ----------
  const avgIncome = R(avg((r) => r.income));
  const incomeBase = Math.max(month.income, avgIncome);
  const essentialMonthly = R(active.length ? avg((r) => sumOf(r.byCat, ESSENTIAL)) : (sumOf(m.byCat, ESSENTIAL) / Math.max(1, dayIdx)) * 30);
  const avgSpent = R(avg((r) => r.spent));
  const pkrOf = (a) => toPKR(balances[idOf(a)] || 0, a.currency || 'PKR', rates) ?? 0;
  const live = accounts.filter((a) => !a.archived);
  const byPurpose = (p) => R(live.filter((a) => (a.purpose || 'daily') === p).reduce((s, a) => s + pkrOf(a), 0));
  const efHave = byPurpose('emergency');
  const efMarked = live.some((a) => a.purpose === 'emergency');
  const efTarget = R(essentialMonthly * efMonths);
  const ef = { months: efMonths, target: efTarget, have: efHave, marked: efMarked, covered: essentialMonthly > 0 ? Math.round((efHave / essentialMonthly) * 10) / 10 : 0, pct: efTarget > 0 ? Math.min(100, R((efHave / efTarget) * 100)) : 0 };
  const savings = { savings: byPurpose('savings'), invest: byPurpose('invest'), daily: byPurpose('daily') };
  const debt = { dene: R(iOwe), lene: R(owedToMe) };
  const leftThisMonth = month.income > 0 ? R(month.income - projected) : null; // is mahine kitna bachega (andaza)

  // ---------- Har mahine ka plan (aamdani ho to) ----------
  let plan = null;
  if (incomeBase > 0) {
    let left = incomeBase;
    const take = (want) => { const v = Math.max(0, Math.min(left, R(want))); left -= v; return v; };
    const needs = take(essentialMonthly || incomeBase * 0.5);
    const debtPay = take(debt.dene > 0 ? Math.min(debt.dene, incomeBase * 0.15) : 0);
    const efSave = take(efTarget > 0 && efHave < efTarget ? Math.min(efTarget - efHave, incomeBase * 0.15) : 0);
    const save = take(saveGoal || incomeBase * 0.1);
    const invest = take(efTarget > 0 && efHave >= efTarget ? incomeBase * 0.1 : 0);
    const wants = R(left);
    plan = { income: R(incomeBase), needs, debt: debtPay, emergency: efSave, save, invest, wants };
  }

  // ---------- Seedhe mashwaray (AI ke bina bhi) ----------
  const tips = [];
  if (budget > 0) {
    if (month.over > 0) tips.push({ tone: 'warn', key: 'over', text: t_("Mahine ka budget Rs {0} se paar ho chuka. Baqi {1} din sirf zaroori kharcha.", month.over.toLocaleString('en-PK'), daysLeft) });
    else if (month.fixedPush) tips.push({ tone: 'warn', key: 'fixed', text: t_("Har mahine wale pakke kharche (Rs {0}, jaise kiraya / bill) abhi baqi hain: un ke aate hi budget paar ho jayega.", R(fixedLeft).toLocaleString('en-PK')) });
    else if (month.crossDate) tips.push({ tone: 'warn', key: 'cross', text: t_("Is raftar se budget {0} paar ho jayega (mahine ke aakhir tak ~Rs {1} upar). Roz Rs {2} tak rakho.", dayName(month.crossDate, t), month.projOver.toLocaleString('en-PK'), month.safePerDay.toLocaleString('en-PK')) });
    else if (dayIdx >= 5) tips.push({ tone: 'good', key: 'ontrack', text: t_("Budget ke andar ho. Is raftar se mahina ~Rs {0} par khatam hoga.", projected.toLocaleString('en-PK')) });
  }
  for (const c of month.cats.slice(0, 2)) {
    if (c.spent > c.lim) tips.push({ tone: 'warn', key: 'cat-' + c.id, cat: c.id, text: t_("{cat} ki had se Rs {0} upar.", (c.spent - c.lim).toLocaleString('en-PK')) });
    else if (c.crossDate) tips.push({ tone: 'warn', key: 'catx-' + c.id, cat: c.id, text: t_("{cat} ki had {0} khatam ho jayegi.", dayName(c.crossDate, t)) });
  }
  if (week.change != null && week.change >= 20 && week.spent - week.prevSame > 500) {
    const up = week.catDelta.find((c) => c.diff > 0);
    tips.push({ tone: 'warn', key: 'weekup', cat: up?.id, text: t_("Is hafte kharcha pichle hafte se {0}% zyada{1}.", week.change, up ? t_(", sab se zyada {cat} mein (+Rs {0})", up.diff.toLocaleString('en-PK')) : '') });
  } else if (week.change != null && week.change <= -15 && week.prevSame > 0) {
    tips.push({ tone: 'good', key: 'weekdown', text: t_("Shabash! Is hafte kharcha pichle hafte se {0}% kam.", Math.abs(week.change)) });
  }
  if (month.income > 0) {
    const rate = R(((month.income - month.spent) / month.income) * 100);
    if (rate >= 20) tips.push({ tone: 'good', key: 'saverate', text: t_("Is mahine aamdani ka {0}% abhi tak bacha hua hai.", rate) });
    if (leftThisMonth != null && leftThisMonth < 0) tips.push({ tone: 'warn', key: 'neg', text: t_("Andaza: is mahine kharcha aamdani se Rs {0} zyada ho jayega.", Math.abs(leftThisMonth).toLocaleString('en-PK')) });
  } else if (!avgIncome) tips.push({ tone: 'tip', key: 'income', text: t_("Apni aamdani (tankhwah, freelance) bhi likho, taake bachat aur plan ka sahi hisaab ban sake.") });
  if (saveGoal > 0 && month.income > 0) {
    const saved = month.income - month.spent;
    if (saved < saveGoal) tips.push({ tone: 'tip', key: 'goal', text: t_("Bachat ka nishana Rs {0}: abhi Rs {1} bache hain.", saveGoal.toLocaleString('en-PK'), Math.max(0, R(saved)).toLocaleString('en-PK')) });
  }
  if (!efMarked && essentialMonthly > 0) tips.push({ tone: 'tip', key: 'ef', text: t_("Emergency fund ke liye ek alag account rakho (kam az kam {0} mahine ka zaroori kharcha: ~Rs {1}). Accounts mein us ko \"Emergency\" chuno.", efMonths, efTarget.toLocaleString('en-PK')) });
  else if (efMarked && efHave < efTarget) tips.push({ tone: 'tip', key: 'ef2', text: t_("Emergency fund {0}% bhara hai ({1} mahine ka kharcha). Har mahine thora daalte raho.", ef.pct, ef.covered) });
  if (debt.dene > 0) tips.push({ tone: 'tip', key: 'debt', text: t_("Aap ne logon / khaton ka Rs {0} dena hai. {1}", debt.dene.toLocaleString('en-PK'), plan?.debt ? `Har mahine Rs ${plan.debt.toLocaleString('en-PK')} chuka do.` : 'Pehle yeh chuka do.') });
  const top = Object.entries(m.byCat).sort((a, b) => b[1] - a[1])[0];
  if (top && m.spent > 0 && top[1] / m.spent > 0.4 && !fixedIds.includes(top[0])) tips.push({ tone: 'tip', key: 'topcat', cat: top[0], text: t_("Is mahine ka {0}% kharcha sirf {cat} par. Yahan thora hath roko to sab se zyada bachat hogi.", R((top[1] / m.spent) * 100)) });

  return { t, week, month, fixed, essentialMonthly, avgSpent, avgIncome, incomeBase: R(incomeBase), ef, savings, debt, plan, leftThisMonth, tips, saveGoal, hasData: avgSpent > 0 || m.spent > 0 || thisW.spent > 0 };
}

// "kal", "Juma ko", "12 Dec ko"
export function dayName(d, t) {
  const n = daysBetween(t, d) - 1;
  if (n <= 0) return t_("aaj");
  if (n === 1) return t_("kal");
  if (n < 7) return t_("{0} ko", [t_("Peer"), t_("Mangal"), t_("Budh"), t_("Jumeraat"), t_("Juma"), t_("Hafta"), t_("Itwaar")][wd(d)]);
  const [, mo, dd] = d.split('-').map(Number);
  return t_("{0} ko", `${dd} ${[t_("Jan"), t_("Feb"), t_("Mar"), t_("Apr"), t_("May"), t_("Jun"), t_("Jul"), t_("Aug"), t_("Sep"), t_("Oct"), t_("Nov"), t_("Dec")][mo - 1]}`);
}

// AI ko jane wala chhota sa khulasa (sirf numbers + category ke naam; koi note / bande ka naam nahi)
export function coachFacts(c, label) {
  const L = (id) => label(id);
  return {
    today: c.t,
    week: { spent: c.week.spent, lastWeekSameDays: c.week.prevSame, changePct: c.week.change, avgLast4Weeks: c.week.avg4, dayOfWeek: c.week.day, top: c.week.top.map((x) => ({ cat: L(x.id), rs: x.v })), changes: c.week.catDelta.map((x) => ({ cat: L(x.id), now: x.now, before: x.prev })) },
    month: { spent: c.month.spent, income: c.month.income, budget: c.month.budget || null, projectedEnd: c.month.projected, daysLeft: c.month.daysLeft, safePerDay: c.month.safePerDay ?? null, budgetCrossOn: c.month.crossDate || null, upcomingFixed: c.month.fixedLeft },
    categoryLimits: c.month.cats.slice(0, 6).map((x) => ({ cat: L(x.id), limit: x.lim, spent: x.spent, projected: x.proj })),
    habits: { avgMonthlySpend: c.avgSpent, avgMonthlyIncome: c.avgIncome, essentialMonthly: c.essentialMonthly, fixedMonthly: c.fixed.map((f) => ({ cat: L(f.id), rs: f.avg })) },
    emergencyFund: { target: c.ef.target, have: c.ef.have, monthsCovered: c.ef.covered, accountMarked: c.ef.marked },
    debts: { iOwe: c.debt.dene, othersOweMe: c.debt.lene },
    plan: c.plan, savingGoal: c.saveGoal || null, leftThisMonth: c.leftThisMonth,
  };
}
