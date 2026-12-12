// "Mera Hisaab": apna paisa, apna kharcha, logon ka khata. Sirf aap ko dikhta hai.
import { t_ } from '../i18n.js';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { InstBadge } from './AccountForm';
import { Plus, ArrowUpRight, ArrowDownLeft, ArrowLeftRight, HandCoins, ChevronRight, FileDown, TrendingDown, TrendingUp, Lock, Search, X, MessageCircle, PiggyBank, Users, Flame, Gauge, Target, RefreshCw, Eye, EyeOff, Minus, Sparkles } from 'lucide-react';
import { idOf, toPKR } from '../../server/money.js';
import { dayLabel, monthName, monthShort, shortDay, thisMonth, timeLabel, today } from '../lib';
import PeriodBar from './PeriodBar';
import { Donut, Bars, PaceLine, Ring, CAT_COLORS, OTHER_COLOR } from './charts';
export { Ring };
import { buckets, fmtDay, periodOf, isCurrent, addDays, daysBetween, weekday, WD } from './period';
import { catMeta, catInfo, kindMeta, money, EXPENSE, INCOME, KINDS, TYPES } from './meta';
import MoneyManager from './MoneyManager';

export function TxnRow({ t, accounts, contacts, onOpen, i = 0, otherName = t_("Dost") }) {
  const m = catMeta(t);
  const Icon = m.icon;
  const acc = accounts.find((a) => idOf(a) === t.accountId);
  const to = accounts.find((a) => idOf(a) === t.toAccountId);
  const who = contacts.find((c) => idOf(c) === t.contactId);
  const cur = acc?.currency || t.currency || 'PKR';
  const sign = t.type === 'transfer' ? 0 : t.type === 'adjust' ? Math.sign(t.amount) : TYPES[t.type]?.sign;
  const fr = t.friend || otherName;
  const khataTitle = { expense: t_("{0} ke saath kharcha", fr), payment: t.type === 'khata_out' ? t_("{0} ko bheje", fr) : t_("{0} se mile", fr), loan: t.type === 'khata_out' ? t_("{0} ko qarz", fr) : t_("{0} se qarz", fr) }[t.khataType];
  const srcName = t.source && t.source !== 'payout' ? t.source.charAt(0).toUpperCase() + t.source.slice(1) : t.payoutId ? t_("Payout") : '';
  const fm = t.forMonth ? t_("{0} ka payout", ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(t.forMonth.slice(5)) - 1]) : '';
  const title = t.note || (t.synthetic ? khataTitle : t.type === 'expense' || t.type === 'income' ? m.label : `${TYPES[t.type].label}${who ? `: ${who.name}` : ''}`);
  const sub = t.type === 'transfer' ? t_("{0} se {1}", acc?.name || '?', to?.name || '?') + (t.rate ? `, rate ${t.rate}` : '') : t.synthetic ? t_("Dosti khata, {0}", acc?.name || '?') : [who && t.note ? who.name : null, acc?.name, !acc && t.contactId ? t_("Purana hisaab") : null].filter(Boolean).join(', ');
  return (
    <motion.button className={'entry' + (t.reversed ? ' reversed' : '')} onClick={() => onOpen(t)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.02 }}>
      <span className={'entry-icon m-' + (['lend', 'borrow', 'got_back', 'paid_back'].includes(t.type) ? 'loan' : sign > 0 ? 'in' : sign < 0 ? 'out' : 'mv')}><Icon size={18} /></span>
      <span className="entry-main">
        <span className="entry-title"><span className="et-text">{title}</span>{srcName && <span className="src-badge">{srcName}</span>}{t.reversed && <span className="rev-badge">{t_("Wapas (reverse)")}</span>}{t.synthetic && t.khataType === 'payment' && <span className="src-badge kh">{t.type === 'khata_out' ? t_("Khata chukaya") : t_("Khata se mila")}</span>}{t.synthetic && t.khataType === 'expense' && <span className="src-badge kh">{t_("Poora bill")}</span>}{t.synthetic && t.khataType === 'loan' && <span className="src-badge kh">{t.type === 'khata_in' ? t_("Dost se liye") : t_("Dost ko diye")}</span>}{t.pending && <span className="edited-tag">{t_("sync baqi")}</span>}</span>
        <span className="entry-sub"><span className="entry-time">{timeLabel(t)}</span>{fm ? `${fm}, ` : ''}{sub}</span>
      </span>
      <span className="entry-side">
        <span className={'entry-amt ' + (sign > 0 ? 'mine' : sign < 0 ? 'theirs' : '')}>{sign > 0 ? '+' : sign < 0 ? '−' : ''}{money(Math.abs(t.amount), cur).replace('Rs ', '')}</span>
        {cur !== 'PKR' && <span className="pill mute">{cur}</span>}
      </span>
    </motion.button>
  );
}

// Khate ke kharche mein mera hissa: account se paise nahi hile, sirf kharcha gina gaya. Paid / baqi saath.
export function ShareRow({ t, onOpen, i = 0 }) {
  const m = catInfo(t.category);
  const Icon = m.icon;
  const pill = t.status === 'paid' ? <span className="pill ok">{t_("Paid")}</span>
    : t.status === 'cleared' ? <span className="pill ok">{t_("Chuka diya")}</span>
    : t.status === 'partial' ? <span className="pill part">{t_("{0} baqi", money(t.left))}</span>
    : t.status === 'due' ? <span className="pill due">{t_("Baqi")}</span>
    : <span className="pill mute">{t_("Group")}</span>;
  return (
    <motion.button className="entry share-row" onClick={() => onOpen(t)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.02 }}>
      <span className="entry-icon m-share"><Icon size={18} /></span>
      <span className="entry-main">
        <span className="entry-title"><span className="et-text">{t.note ? t.note.charAt(0).toUpperCase() + t.note.slice(1) : m.label}</span><span className="src-badge kh">{t_("Mera hissa")}</span></span>
        <span className="entry-sub"><span className="entry-time">{timeLabel(t)}</span>{t.byMe ? t_("Aap ne diye · {0} khata", t.friend) : t_("{0} ne diye · {1} khata", t.payerName, t.friend)}</span>
      </span>
      <span className="entry-side">
        <span className="entry-amt share">{money(t.amount).replace('Rs ', '')}</span>
        {pill}
      </span>
    </motion.button>
  );
}

// Raqam chhupi ho to yeh dikhta hai
export const DOTS = '••••••';

function groupByDay(list) {
  const g = [];
  for (const t of list) { const last = g.at(-1); if (last && last.day === t.date) last.items.push(t); else g.push({ day: t.date, items: [t] }); }
  return g;
}
const sortTx = (a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

const ago = (at) => {
  if (!at) return '';
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? 'abhi' : m < 60 ? t_("{0} min pehle", m) : t_("{0} ghante pehle", Math.round(m / 60));
};

// Live rate ki line (sirf jab koi non-PKR account ho)
export function RateLine({ accounts, rates, live, prefs, onRates, light }) {
  const used = [...new Set(accounts.filter((a) => !a.archived && a.currency !== 'PKR').map((a) => a.currency))];
  if (!used.length) return null;
  return (
    <button className={'rate-line' + (light ? ' light' : '')} onClick={onRates}>
      {used.map((c) => {
        const manual = (prefs?.manual || []).includes(c);
        const r = rates[c];
        return (
          <span key={c}>
            {!manual && live?.rates?.[c] ? <i className="live-dot" /> : null}
            1 {c} = {r ? money(r) : '?'}
            <small>{r ? (manual ? t_("aap ka likha") : live?.sources?.[c] ? `${live.sources[c]}, ${ago(live.at)}` : t_("purana rate")) : t_("rate likho")}</small>
          </span>
        );
      })}
    </button>
  );
}

function AccCard({ a, b, rates, onOpen, onRemove, hide, i = 0 }) {
  const pkr = a.currency !== 'PKR' ? toPKR(b, a.currency, rates) : null;
  const zero = Math.abs(b) < 0.005;
  return (
    <motion.div className="acc-wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ delay: i * 0.04 }} layout>
      <motion.button className={'acc-tile k-' + (a.kind || 'other')} whileTap={{ scale: 0.97 }} onClick={() => onOpen(a)}>
        <InstBadge name={a.name} kind={a.kind} size={36} />
        <span className="acc-name">{a.name}</span>
        <b className={b < 0 && !hide ? 'neg' : ''}>{hide ? DOTS : money(b, a.currency)}</b>
        <small>{pkr != null ? (hide ? '≈ ' + DOTS : `≈ ${money(pkr)}`) : a.currency !== 'PKR' ? t_("rate nahi") : kindMeta(a.kind).label}</small>
      </motion.button>
      {zero && onRemove && <button className="acc-minus" onClick={() => onRemove(a)} aria-label={t_("{0} home se hatao", a.name)}><Minus size={15} strokeWidth={3} /></button>}
    </motion.div>
  );
}

function EmptyMera({ onNewAccount, otherName }) {
  return (
    <div className="screen">
      <header className="page-head"><h1>{t_("Mera Hisaab")}</h1><p className="private"><Lock size={13} />{' '}{t_("Sirf aap ko dikhta hai")}{otherName ? t_(". {0} ko nahi.", otherName) : t_(", kisi aur ko nahi.")}</p></header>
      <div className="empty mera-empty">
        <p><b>{t_("Apna pehla account banao.")}</b>{' '}{t_("Cash, bank, JazzCash, Easypaisa, Binance: jahan jahan paise hain.")}</p>
        <button className="btn primary" onClick={onNewAccount}><Plus size={18} />{' '}{t_("Account banao")}</button>
      </div>
    </div>
  );
}

/* ---------------- Budget ring + category budgets ---------------- */
const level = (spent, lim) => (spent > lim ? 'over' : spent > lim * 0.8 ? 'warn' : 'ok');
export function CatBudgetList({ catBudgets, byCat, max = 99 }) {
  const rows = Object.entries(catBudgets || {}).map(([id, lim]) => ({ id, lim, spent: byCat[id] || 0, c: catInfo(id) }))
    .sort((a, b) => b.spent / b.lim - a.spent / a.lim).slice(0, max);
  if (!rows.length) return null;
  return (
    <div className="cbl">
      {rows.map(({ id, lim, spent, c }) => {
        const I = c.icon; const lv = level(spent, lim);
        return (
          <div key={id} className="cbl-row">
            <span className={'cbl-ic ' + lv}><I size={15} /></span>
            <span className="cbl-main">
              <span className="cbl-top"><b>{c.label}</b><small className={lv}>{spent > lim ? `${money(spent - lim)} upar` : `${money(lim - spent)} baqi`}</small></span>
              <span className="b-bar thin"><motion.i className={lv === 'ok' ? '' : lv} initial={{ width: 0 }} animate={{ width: Math.min(100, (spent / lim) * 100) + '%' }} /></span>
              <small className="cbl-sub">{money(spent)} / {money(lim)}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function BudgetHome({ report, budget, catBudgets, otherName, onGo, onBudget }) {
  const t = today(); const [y, m] = report.month.split('-').map(Number);
  const daysIn = new Date(y, m, 0).getDate(); const day = Number(t.slice(8)); const left = Math.max(0, daysIn - day);
  const pct = budget > 0 ? report.spent / budget : 0; const lv = budget > 0 ? level(report.spent, budget) : 'ok';
  const hasCat = Object.keys(catBudgets || {}).length > 0;
  return (
    <section className="btrack">
      <header className="bt-head">
        <button className="bt-title" onClick={() => onGo('analytics')}><b>{monthName(report.month)}</b><ChevronRight size={16} /></button>
        <button className="text-btn" onClick={onBudget}><Target size={15} /> {budget > 0 || hasCat ? t_("Budget badlo") : t_("Budget rakho")}</button>
      </header>
      {budget > 0 ? (
        <div className="bt-main">
          <Ring pct={pct} tone={lv}>
            <b>{Math.round(pct * 100)}%</b><small>{t_("istemal")}</small>
          </Ring>
          <div className="bt-side">
            <span className="bt-l">{t_("Kharch hua")}</span>
            <b className="bt-big">{money(report.spent)}</b>
            <span className="bt-of">{money(budget)}{' '}{t_("ke budget mein se")}</span>
            <span className={'bt-left ' + lv}>{report.spent > budget ? t_("{0} upar chala gaya", money(report.spent - budget)) : `${money(budget - report.spent)} baqi`}</span>
            {report.spent <= budget && left > 0 && <span className="bt-day">{t_("Roz {0} tak, {1} din", money(Math.floor((budget - report.spent) / left)), left)}</span>}
          </div>
        </div>
      ) : null}
      <div className="bt-stats">
        <div><span><ArrowDownLeft size={13} />{' '}{t_("Aaye")}</span><b className="pos">{money(report.income)}</b></div>
        <div><span><ArrowUpRight size={13} />{' '}{t_("Gaye")}</span><b className="neg">{money(report.spent)}</b></div>
        <div><span>{t_("Bacha")}</span><b className={report.saved < 0 ? 'neg' : ''}>{money(report.saved)}</b></div>
      </div>
      {hasCat && <CatBudgetList catBudgets={catBudgets} byCat={report.byCat} max={3} />}
      {!budget && !hasCat && <button className="bt-cta" onClick={onBudget}><Target size={18} /><span><b>{t_("Mahine ka budget rakho")}</b><small>{t_("Kul had aur har category (khana, safar, family...) ki alag had")}</small></span><ChevronRight size={16} /></button>}
      {report.lent > 0 && <p className="mm-note">{t_("Is mahine")}{' '}{money(report.lent)}{' '}{t_("qarz diya: yeh kharcha nahi, budget mein nahi gina (wapas aana hai).")}</p>}
      {report.khata > 0 && <p className="mm-note">{t_("Kharche mein")}{' '}{otherName ? t_("{0} wale khate", otherName) : t_("dosti khaton")}{' '}{t_("ka aap ka hissa")}{' '}{money(report.khata)}{' '}{t_("bhi shamil hai")}</p>}
    </section>
  );
}

/* ---------------- Home ---------------- */
export function MeraHome({ mine, allTx, balances, report, worth, owedToMe, iOwe, rates, live, otherName, budget, catBudgets, onBudget, onRefresh, onAdd, onOpenAccount, onOpenTxn, onNewAccount, onRates, onAll, onGo, onSettle, onRemoveAccount, hide = false, onToggleHide }) {
  const H = (v, cur) => (hide ? DOTS : money(v, cur));
  const accounts = mine.accounts.filter((a) => !a.archived);
  const recent = useMemo(() => [...allTx].sort(sortTx).slice(0, 8), [allTx]);
  const [spin, setSpin] = useState(false); // hooks hamesha return se pehle
  if (!accounts.length) return <EmptyMera onNewAccount={onNewAccount} otherName={otherName} />;
  const needRate = Object.keys(worth.unconverted).length > 0;
  const refresh = async () => { if (spin) return; setSpin(true); await onRefresh?.(); setTimeout(() => setSpin(false), 400); };
  return (
    <div className="screen">
      <section className="hero mera-hero">
        <motion.button className={'hero-refresh' + (spin ? ' spin' : '')} whileTap={{ scale: 0.88 }} onClick={refresh} aria-label={t_("Sab refresh karo")}><RefreshCw size={17} /></motion.button>
        {onToggleHide && <motion.button className="hero-refresh hero-eye" whileTap={{ scale: 0.88 }} onClick={onToggleHide} aria-label={hide ? t_("Raqam dikhao") : t_("Raqam chhupao")}>{hide ? <Eye size={17} /> : <EyeOff size={17} />}</motion.button>}
        <p className="private light"><Lock size={12} />{' '}{t_("Sirf aap ko dikhta hai")}</p>
        <p className="hero-line">{t_("Kul paisa")}</p>
        <motion.p className={'hero-amt' + (hide ? ' hidden-amt' : '')} key={hide ? 'h' : Math.round(worth.pkr)} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} onClick={hide ? onToggleHide : undefined}>{H(worth.pkr)}</motion.p>
        {needRate ? <button className="hero-link" onClick={onRates}>{Object.entries(worth.unconverted).map(([c, v]) => H(v, c)).join(', ')}{' '}{t_("alag hain: rate likho")}</button>
          : <RateLine accounts={accounts} rates={rates} live={live} prefs={mine.prefs} onRates={onRates} light />}
        <div className="worth-pills">
          <button onClick={() => onGo('people')}><span>{t_("Logon par")}</span><b>{H(owedToMe)}</b></button>
          <button onClick={() => onGo('people')}><span>{t_("Aap par")}</span><b>{H(iOwe)}</b></button>
        </div>
        {(owedToMe > 0 || iOwe > 0) && <p className="hero-net">{t_("Asal maaliyat (len-den mila kar):")}{' '}<b>{H(Math.round(worth.pkr + owedToMe - iOwe))}</b></p>}
        {onSettle && <button className="hero-link" onClick={onSettle}><HandCoins size={14} />{' '}{t_("Dost ka khata chukao")}</button>}
        <div className="quick4 colored">
          {[
            ['expense', t_("Kharcha"), ArrowUpRight, 'q-out'], ['income', t_("Aamdani"), ArrowDownLeft, 'q-in'], ['transfer', t_("Transfer"), ArrowLeftRight, 'q-mv'], ['lend', t_("Qarz"), HandCoins, 'q-loan'],
          ].map(([t, l, I, c]) => (
            <motion.button key={t} className={c} whileTap={{ scale: 0.94 }} onClick={() => onAdd(t)}><span><I size={20} strokeWidth={2.3} /></span>{l}</motion.button>
          ))}
        </div>
      </section>

      <section className="home-accs">
        <header className="block-head">
          <h2>{t_("Accounts")}</h2>
          <button className="text-btn" onClick={onNewAccount}><Plus size={16} />{' '}{t_("Naya")}</button>
        </header>
        <div className="acc-grid">
          <AnimatePresence initial={false}>{accounts.map((a, i) => <AccCard key={idOf(a)} a={a} i={i} b={balances[idOf(a)] || 0} rates={rates} hide={hide} onOpen={onOpenAccount} onRemove={onRemoveAccount} />)}</AnimatePresence>
          <motion.button className="acc-tile acc-add" whileTap={{ scale: 0.97 }} onClick={onNewAccount} layout><Plus size={20} /><span>{t_("Naya account")}</span></motion.button>
        </div>
      </section>

      <BudgetHome report={report} budget={budget} catBudgets={catBudgets} otherName={otherName} onGo={onGo} onBudget={onBudget} />

      <section className="list-block">
        <header className="block-head">
          <h2>{t_("Taaza len-den")}</h2>
          {allTx.length > 0 && <button className="text-btn" onClick={onAll}>{t_("Sab dekho")}{' '}<ChevronRight size={16} /></button>}
        </header>
        {recent.length === 0 ? <div className="empty"><p>{t_("Abhi koi len-den nahi. Upar se kharcha ya aamdani likho.")}</p></div> : (
          <div className="entries">{recent.map((t, i) => <TxnRow key={idOf(t)} t={t} i={i} accounts={mine.accounts} contacts={mine.contacts} otherName={otherName} onOpen={onOpenTxn} />)}</div>
        )}
      </section>
    </div>
  );
}

/* ---------------- Accounts ---------------- */
export const PURPOSES = [
  { id: 'daily', label: t_("Roz ka"), short: '' },
  { id: 'savings', label: t_("Bachat"), short: t_("Bachat") },
  { id: 'emergency', label: t_("Emergency fund"), short: t_("Emergency") },
  { id: 'invest', label: t_("Invest"), short: t_("Invest") },
];
const KIND_COL = { cash: '#15925C', bank: '#3442B8', wallet: '#C2410C', crypto: '#D4931A', other: '#7C3AED' };
export function MeraAccounts({ mine, balances, worth, rates, live, owedToMe = 0, iOwe = 0, allTx = [], onOpenAccount, onNewAccount, onRates, onAdd, onRestore, onGo, hide = false, onToggleHide }) {
  const [showOld, setShowOld] = useState(false);
  const accounts = mine.accounts.filter((a) => !a.archived);
  const archived = mine.accounts.filter((a) => a.archived);
  const t = today(); const mk = t.slice(0, 7);
  // Is mahine har account mein kitna aaya / gaya (transfer bhi)
  const flow = useMemo(() => {
    const f = {};
    const add = (id, k, v) => { if (!id) return; f[id] = f[id] || { in: 0, out: 0 }; f[id][k] += v; };
    for (const x of allTx) {
      if (x.reversed || !String(x.date).startsWith(mk)) continue;
      const a = Number(x.amount) || 0;
      if (x.type === 'transfer') { add(x.accountId, 'out', a); add(x.toAccountId, 'in', Number(x.toAmount ?? a) || 0); continue; }
      if (x.type === 'adjust') { add(x.accountId, a >= 0 ? 'in' : 'out', Math.abs(a)); continue; }
      const sign = TYPES[x.type]?.sign;
      if (sign > 0) add(x.accountId, 'in', a); else if (sign < 0) add(x.accountId, 'out', a);
    }
    return f;
  }, [allTx, mk]);
  if (!accounts.length && !archived.length) return <EmptyMera onNewAccount={onNewAccount} />;
  const H = (v, cur) => (hide ? DOTS : money(v, cur));
  const pkrOf = (a) => { const b = balances[idOf(a)] || 0; return a.currency === 'PKR' ? b : toPKR(b, a.currency, rates); };
  const net = Math.round(worth.pkr + owedToMe - iOwe);
  const kinds = KINDS.map((k) => {
    const list = accounts.filter((a) => kindMeta(a.kind).id === k.id);
    return { k, list, total: list.reduce((s, a) => s + Math.max(0, pkrOf(a) ?? 0), 0) };
  }).filter((g) => g.list.length);
  const pos = kinds.reduce((s, g) => s + g.total, 0) || 1;
  const toggle = () => onToggleHide?.();
  return (
    <div className="screen accs">
      <header className="page-head row">
        <div><h1>{t_("Accounts")}</h1><p className="muted">{accounts.length === 1 ? t_("1 account") : t_("{0} accounts", accounts.length)}</p></div>
        <button className="icon-btn ghost-i" onClick={toggle} aria-label={hide ? t_("Raqam dikhao") : t_("Raqam chhupao")}>{hide ? <Eye size={19} /> : <EyeOff size={19} />}</button>
      </header>

      <section className="acc-sum">
        <span className="acc-sum-l">{t_("Asal maaliyat")}</span>
        <b className="acc-sum-v">{H(net)}</b>
        <small className="acc-sum-s">{t_("Accounts + jo logon se milne − jo aap ne dene")}</small>
        <div className="acc-sum-row">
          <div><span>{t_("Accounts mein")}</span><b>{H(worth.pkr)}</b></div>
          <button onClick={() => onGo?.('people')}><span>{t_("Milne hain")}</span><b className="pos">{H(owedToMe)}</b></button>
          <button onClick={() => onGo?.('people')}><span>{t_("Dene hain")}</span><b className="negl">{H(iOwe)}</b></button>
        </div>
        {kinds.filter((g) => g.total > 0).length > 1 && (
          <>
            <div className="acc-split">{kinds.filter((g) => g.total > 0).map((g) => <motion.i key={g.k.id} style={{ background: KIND_COL[g.k.id] }} initial={{ width: 0 }} animate={{ width: (g.total / pos) * 100 + '%' }} transition={{ duration: 0.7 }} />)}</div>
            <div className="acc-split-l">{kinds.filter((g) => g.total > 0).map((g) => <span key={g.k.id}><i style={{ background: KIND_COL[g.k.id] }} />{g.k.label} {Math.round((g.total / pos) * 100)}%</span>)}</div>
          </>
        )}
        {Object.keys(worth.unconverted).length > 0 && <button className="hero-link" onClick={onRates}>{Object.entries(worth.unconverted).map(([c, v]) => money(v, c)).join(', ')}{' '}{t_("ka rate nahi: likho")}</button>}
      </section>

      <div className="acc-actions">
        <button onClick={() => onAdd('transfer')}><ArrowLeftRight size={17} />{' '}{t_("Transfer")}</button>
        <button onClick={onNewAccount}><Plus size={17} />{' '}{t_("Naya account")}</button>
      </div>
      <RateLine accounts={accounts} rates={rates} live={live} prefs={mine.prefs} onRates={onRates} />

      {kinds.map(({ k, list }) => (
        <section key={k.id} className="acc-group">
          <h3><span>{k.label}</span><span>{H(list.reduce((s, a) => s + (pkrOf(a) ?? 0), 0))}</span></h3>
          <div className="ac-cards">
            {list.map((a, i) => {
              const b = balances[idOf(a)] || 0;
              const pkr = a.currency !== 'PKR' ? toPKR(b, a.currency, rates) : null;
              const f = flow[idOf(a)];
              const pur = PURPOSES.find((p) => p.id === a.purpose && p.short);
              return (
                <motion.button key={idOf(a)} className={'ac-card k-' + (a.kind || 'other')} whileTap={{ scale: 0.98 }} onClick={() => onOpenAccount(a)}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <InstBadge name={a.name} kind={a.kind} size={44} />
                  <span className="ac-card-m">
                    <span className="ac-card-n">{a.name}{pur && <em className={'pur ' + pur.id}>{pur.short}</em>}{a.currency !== 'PKR' && <em className="pur cur">{a.currency}</em>}</span>
                    <span className="ac-card-f">{f ? <>{f.in > 0 && <i className="pos">+{H(f.in, a.currency).replace('Rs ', '')}</i>}{f.out > 0 && <i className="neg">−{H(f.out, a.currency).replace('Rs ', '')}</i>}<small>{t_("is mahine")}</small></> : <small>{t_("Is mahine koi len-den nahi")}</small>}</span>
                  </span>
                  <span className="ac-card-b">
                    <b className={b < 0 ? 'neg' : ''}>{H(b, a.currency)}</b>
                    {pkr != null ? <small>≈ {H(pkr)}</small> : a.currency !== 'PKR' ? <small>{t_("rate nahi")}</small> : null}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </section>
      ))}

      {archived.length > 0 && (
        <section className="acc-group">
          <button className="ac-old-t" onClick={() => setShowOld(!showOld)}>{t_("Band accounts (")}{archived.length}) <ChevronRight size={15} className={showOld ? 'rot' : ''} /></button>
          {showOld && <div className="ac-cards">{archived.map((a) => (
            <div key={idOf(a)} className="ac-card old">
              <span className="ac-card-m"><span className="ac-card-n">{a.name}</span><small>{t_("Purana hisaab mehfooz hai")}</small></span>
              <button className="btn ghost small-g" onClick={() => onRestore?.(a)}>{t_("Wapas kholo")}</button>
            </div>
          ))}</div>}
        </section>
      )}
    </div>
  );
}

/* ---------------- Analytics ---------------- */
const inPKR = (t, accounts, rates) => toPKR(Math.abs(t.amount), accounts.find((a) => idOf(a) === t.accountId)?.currency || t.currency || 'PKR', rates);
export function MeraAnalytics({ mine, period, setPeriod, onPick, reportRange, reportFor, budget, catBudgets = {}, onBudget, otherName, onPdf, minDate, coach, me, online, onAccounts, onManager, allTx = [] }) {
  const r = reportRange(period);
  // Dost ko khata chukane ke paise (adaigi) kharcha nahi: asal kharcha categories mein pehle hi gina ja chuka
  const settled = useMemo(() => Math.round(allTx.filter((x) => x.synthetic && x.type === 'khata_out' && x.khataType === 'payment' && x.date >= r.from && x.date <= r.to).reduce((a, x) => a + (Number(x.amount) || 0), 0)), [allTx, r.from, r.to]);
  const t = today();
  const bk = useMemo(() => buckets(period, minDate), [period, minDate]);
  const bars = bk.map((b) => {
    let v = 0; for (const [d, x] of Object.entries(r.byDay)) if (d >= b.from && d <= b.to) v += x;
    return { key: b.key, label: b.label, v: Math.round(v), title: b.from === b.to ? dayLabel(b.from) : `${fmtDay(b.from)} – ${fmtDay(b.to)}` };
  });
  const daily = bk.length && bk[0].from === bk[0].to;
  const cats = Object.entries(r.byCat).sort((a, b) => b[1] - a[1]);
  const donut = cats.slice(0, cats.length > 6 ? 5 : 6).map(([id, v], i) => ({ id, v, label: catInfo(id).label, color: CAT_COLORS[i] }));
  if (cats.length > 6) donut.push({ id: 'baqi', label: t_("Baqi sab"), v: cats.slice(5).reduce((a, [, v]) => a + v, 0), color: OTHER_COLOR });
  const inc = Object.entries(r.inCat).sort((a, b) => b[1] - a[1]);
  // Raftar: jama hota kharcha (din ba din)
  const pace = useMemo(() => {
    if (r.days > 62 || period.kind === 'all') return null;
    const now = []; const prev = []; let a = 0, b = 0;
    for (let i = 0; i < r.days; i++) {
      const d = addDays(r.from, i); const pd = addDays(r.prev.from, i);
      b += r.prev.byDay[pd] || 0; prev.push(Math.round(b));
      if (d <= t) { a += r.byDay[d] || 0; now.push(Math.round(a)); }
    }
    return { now, prev };
  }, [r, period.kind, t]);
  const wdays = useMemo(() => {
    const w = Array(7).fill(0);
    for (const [d, v] of Object.entries(r.byDay)) w[weekday(d)] += v;
    return WD.map((l, i) => ({ key: String(i), label: l, title: l, v: Math.round(w[i]) }));
  }, [r.byDay]);
  const isMonth = period.kind === 'month'; const cur = isCurrent(period);
  const dayIdx = cur ? daysBetween(r.from, t) : r.days; const left = r.days - dayIdx;
  // Is mahine ka andaza Money Manager wala (pakke kharche ek dafa ginta hai), warna seedhi raftar
  const projection = isMonth && cur && coach ? coach.month.projected : cur && dayIdx > 2 ? Math.round((r.spent / dayIdx) * r.days) : null;
  const trend = useMemo(() => {
    const out = []; const base = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, 1);
    for (let i = 5; i >= 0; i--) { const x = new Date(base.getFullYear(), base.getMonth() - i, 1); const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; const rr = reportFor(k); out.push({ k, spent: rr.spent, income: rr.income }); }
    return out;
  }, [reportFor, t]);
  const maxT = Math.max(1, ...trend.flatMap((x) => [x.spent, x.income]));
  const topCat = cats[0];
  const loans = r.lent || r.gotBack || r.borrowed || r.paidBack;
  return (
    <div className="screen">
      <header className="page-head"><h1>{t_("Analytics")}</h1></header>
      {coach && onManager && (
        <button className="mm-link" onClick={onManager}>
          <span className="mm-link-ic"><Sparkles size={18} /></span>
          <span className="mm-link-t"><b>{t_("Money Manager")}</b><small>{t_("Hafte ka hisaab, plan aur mashwara")}</small></span>
          <ChevronRight size={18} />
        </button>
      )}
      <h2 className="sec-title">{t_("Kisi bhi muddat ka hisaab")}</h2>
      <PeriodBar period={period} setPeriod={setPeriod} onPick={onPick} />

      <section className="panel a-sum">
        <div className="a-big">
          <span>{t_("Kharcha")}</span>
          <motion.b key={r.spent} initial={{ opacity: 0.3, y: 6 }} animate={{ opacity: 1, y: 0 }}>{money(r.spent)}</motion.b>
          {r.change != null && <em className={r.change > 0 ? 'up' : 'down'}>{r.change > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {Math.abs(r.change)}% {r.change > 0 ? t_("zyada") : t_("kam")}{' '}{t_("pichli dafa se")}</em>}
        </div>
        <div className="mstats">
          <div><span>{t_("Aamdani")}</span><b className="pos">{money(r.income)}</b></div>
          <div><span>{t_("Bacha")}</span><b className={r.saved < 0 ? 'neg' : 'pos'}>{money(r.saved)}</b></div>
          <div><span>{t_("Roz ka avg")}</span><b>{money(r.perDay)}</b></div>
        </div>
        <div className="insights">
          {topCat && <p><Flame size={16} />{' '}{t_("Sab se zyada")}{' '}<b>{catInfo(topCat[0]).label}</b>{' '}{t_("par:")}{' '}{Math.round((topCat[1] / r.spent) * 100)}%</p>}
          {r.income > 0 && <p><PiggyBank size={16} />{' '}{t_("Aamdani ka")}{' '}<b>{Math.round((r.saved / r.income) * 100)}%</b> {r.saved >= 0 ? 'bacha' : t_("zyada kharch hua")}</p>}
          {projection != null && <p><Gauge size={16} />{' '}{t_("Is raftar se")}{' '}{isMonth ? 'mahina' : t_("ye muddat")} <b>{money(projection)}</b>{' '}{t_("par khatam hogi")}</p>}
          {r.khata > 0 && <p><Users size={16} />{' '}{t_("Is mein")}{' '}{otherName ? t_("{0} wale khate", otherName) : t_("dosti khaton")}{' '}{t_("ka aap ka hissa")}{' '}<b>{money(r.khata)}</b>{t_(", apni apni category mein")}</p>}
          {settled > 0 && <p><HandCoins size={16} />{' '}{t_("Doston ko khata chukane ke")}{' '}{money(settled)}{' '}{t_("kharche mein nahi gine (warna do dafa ginte)")}</p>}
        </div>
      </section>

      {isMonth && (
        budget > 0 || Object.keys(catBudgets).length ? (
          <section className="panel budget">
            <header className="panel-head row2"><h2>{t_("Budget")}</h2><button className="text-btn" onClick={onBudget}>{t_("Badlo")}</button></header>
            {budget > 0 && <><div className="b-bar"><motion.i className={r.spent > budget ? 'over' : r.spent > budget * 0.8 ? 'warn' : ''} initial={{ width: 0 }} animate={{ width: Math.min(100, (r.spent / budget) * 100) + '%' }} /></div>
            <p className="b-line"><b>{money(r.spent)}</b> / {money(budget)} ({Math.round((r.spent / budget) * 100)}%)</p></>}
            {!(budget > 0) ? null : r.spent > budget ? <p className="b-msg over">{t_("Budget se")}{' '}{money(r.spent - budget)}{' '}{t_("zyada ho gaya. Ab hath rok lo.")}</p>
              : cur ? <p className="b-msg">{t_("{0} baqi.", money(budget - r.spent))}{' '}{left > 0 ? <>{t_("Agle")}{' '}{left}{' '}{t_("din mein roz")}{' '}<b>{money(Math.floor((budget - r.spent) / left))}</b>{' '}{t_("tak chala sakte ho.")}</> : null}</p>
                : <p className="b-msg">{money(budget - r.spent)}{' '}{t_("bach gaye. Shabash.")}</p>}
            {budget > 0 && projection != null && projection > budget && r.spent <= budget && <p className="b-msg warn">{t_("Dhyan: is raftar se mahina budget se")}{' '}{money(projection - budget)}{' '}{t_("upar jayega.")}</p>}
            {Object.keys(catBudgets).length > 0 && <><p className="cbl-h">{t_("Har category")}</p><CatBudgetList catBudgets={catBudgets} byCat={r.byCat} /></>}
          </section>
        ) : (
          <button className="panel budget-cta" onClick={onBudget}><Target size={20} /><span><b>{t_("Mahine ka budget rakho")}</b><small>{t_("Pata chalta rahega kitna baqi hai aur roz kitna chala sakte ho")}</small></span><ChevronRight size={18} /></button>
        )
      )}

      {r.spent === 0 && r.income === 0 ? <div className="empty"><p>{t_("Is muddat mein kuch nahi likha.")}</p></div> : null}

      {pace && r.spent > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Kharche ki raftar")}</h2><p className="muted">{t_("Din ba din jama hota kharcha, pichli dafa ke muqable")}</p></header>
          <PaceLine now={pace.now} prev={pace.prev} limit={isMonth ? budget : 0} labels={[fmtDay(r.from), fmtDay(r.to)]} />
        </section>
      )}

      {r.spent > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{daily ? t_("Roz ka kharcha") : bk.length && daysBetween(bk[0].from, bk[0].to) > 7 ? t_("Har mahine ka kharcha") : t_("Har hafte ka kharcha")}</h2></header>
          <Bars data={bars} avg={bars.length > 1 ? Math.round(bars.reduce((a, b) => a + b.v, 0) / bars.length) : 0} highlight={daily ? t : null} />
        </section>
      )}

      {donut.length > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Kis cheez par kharcha")}</h2></header>
          <Donut items={donut} total={r.spent} centerLabel="Kul kharcha" />
        </section>
      )}

      {r.days >= 7 && r.spent > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Kis din zyada kharcha")}</h2><p className="muted">{t_("Hafte ke har din ka jama")}</p></header>
          <Bars data={wdays} height={130} color="#E0A021" />
        </section>
      )}

      {r.top.length > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Sab se bare kharche")}</h2></header>
          <ol className="top-list">
            {r.top.map((x, i) => {
              const c = catInfo(x.category || 'other'); const I = c.icon;
              return <li key={i}><span className="entry-icon m-out"><I size={16} /></span><span className="tl-main"><b>{x.note || c.label}</b><small>{dayLabel(x.date)}{x.khata ? `, ${otherName} khata` : ''}</small></span><b>{money(x.pkr)}</b></li>;
            })}
          </ol>
        </section>
      )}

      {inc.length > 0 && (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Aamdani kahan se")}</h2></header>
          <div className="cats">
            {inc.map(([id, v]) => {
              const c = catInfo(id, 'income'); const I = c.icon;
              return (
                <div key={id} className="cat-row">
                  <I size={17} /><span className="cat-name">{c.label}</span>
                  <span className="cat-bar"><motion.i className="inc" initial={{ width: 0 }} animate={{ width: (v / inc[0][1]) * 100 + '%' }} /></span>
                  <b>{money(v)}</b><small className="cat-pct">{Math.round((v / r.income) * 100)}%</small>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {loans ? (
        <section className="panel">
          <header className="panel-head"><h2>{t_("Qarz is muddat mein")}</h2></header>
          <div className="mstats four">
            <div><span>{t_("Diya")}</span><b>{money(r.lent)}</b></div><div><span>{t_("Wapas mila")}</span><b className="pos">{money(r.gotBack)}</b></div>
            <div><span>{t_("Liya")}</span><b>{money(r.borrowed)}</b></div><div><span>{t_("Lautaya")}</span><b>{money(r.paidBack)}</b></div>
          </div>
        </section>
      ) : null}

      <section className="panel">
        <header className="panel-head row2"><h2>{t_("Pichle 6 mahine")}</h2><span className="legend"><i className="l-out" />{' '}{t_("Kharcha")}{' '}<i className="l-in" />{' '}{t_("Aamdani")}</span></header>
        <div className="trend">
          {trend.map((x) => (
            <button key={x.k} className={'trend-col' + (period.kind === 'month' && period.from.startsWith(x.k) ? ' on' : '')} onClick={() => setPeriod(periodOf('month', x.k + '-01'))}>
              <span className="trend-bars">
                <motion.i className="t-out" initial={{ height: 0 }} animate={{ height: (x.spent / maxT) * 100 + '%' }} />
                <motion.i className="t-in" initial={{ height: 0 }} animate={{ height: (x.income / maxT) * 100 + '%' }} />
              </span>
              <small>{monthShort(x.k)}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="mera-foot">
        <button className="btn ghost wide" onClick={() => onPdf(period)}><FileDown size={18} />{' '}{t_("Is muddat ki PDF")}</button>
        <p className="hint center">{t_("PDF ko Claude ya ChatGPT ko de kar mashwara le sakte hain.")}</p>
      </div>
    </div>
  );
}

/* ---------------- Len-den (saare transactions) ---------------- */
const IN_T = ['income', 'borrow', 'got_back', 'khata_in'];
const OUT_T = ['expense', 'lend', 'paid_back', 'khata_out'];
export function MeraTxns({ mine, allTx, shares = [], rates, period, setPeriod, onPick, onOpen, otherName, onPdf }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [acc, setAcc] = useState('all');
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return [...allTx, ...shares].sort(sortTx).filter((t) => {
      if (t.date < period.from || t.date > period.to) return false;
      if (t.share) { if (acc !== 'all' || !['all', 'expense', 'khata'].includes(type)) return false; }
      else if (type === 'khata' ? !t.synthetic : type !== 'all' && !(type === 'loan' ? ['lend', 'borrow', 'got_back', 'paid_back'].includes(t.type) : t.type === type)) return false;
      if (acc !== 'all' && t.accountId !== acc && t.toAccountId !== acc) return false;
      if (!ql) return true;
      const who = mine.contacts.find((c) => idOf(c) === t.contactId)?.name || '';
      return [t.note, t.share ? catInfo(t.category).label : catMeta(t).label, who, t.friend || '', String(Math.round(Math.abs(t.amount)))].join(' ').toLowerCase().includes(ql);
    });
  }, [allTx, shares, mine.contacts, q, type, acc, period]);
  // Khaton mein mera hissa: kitna main ne khud diya, kitna chuka diya, kitna abhi baqi
  const shareSum = useMemo(() => {
    const r = { total: 0, mine: 0, cleared: 0, due: 0, n: 0 };
    for (const t of list) {
      if (!t.share) continue;
      r.n++; r.total += t.amount;
      if (t.status === 'paid') r.mine += t.amount;
      else if (t.status === 'cleared') r.cleared += t.amount;
      else if (t.status === 'partial') { r.due += t.left; r.cleared += t.amount - t.left; }
      else if (t.status === 'due') r.due += t.amount;
    }
    return r;
  }, [list]);
  const tot = useMemo(() => {
    let i = 0, o = 0;
    for (const t of list) {
      if (t.reversed) continue;
      const v = inPKR(t, mine.accounts, rates) || 0;
      if (IN_T.includes(t.type) || (t.type === 'adjust' && t.amount > 0)) i += v;
      else if (OUT_T.includes(t.type) || (t.type === 'adjust' && t.amount < 0)) o += v;
    }
    return { i: Math.round(i), o: Math.round(o) };
  }, [list, mine.accounts, rates]);
  const dayNet = (items) => {
    let n = 0;
    for (const t of items) { if (t.reversed) continue; const v = inPKR(t, mine.accounts, rates) || 0; if (IN_T.includes(t.type)) n += v; else if (OUT_T.includes(t.type)) n -= v; else if (t.type === 'adjust') n += Math.sign(t.amount) * v; }
    return Math.round(n);
  };
  return (
    <div className="screen">
      <header className="page-head row">
        <div><h1>{t_("Len-den")}</h1><p className="muted">{t_("{0} entries", list.length)}</p></div>
        <button className="btn ghost small-g" onClick={() => onPdf(period)}><FileDown size={16} />{' '}{t_("PDF")}</button>
      </header>
      <PeriodBar period={period} setPeriod={setPeriod} onPick={onPick} withAll />
      <div className="tx-tot">
        <div><span>{t_("Aaye")}</span><b className="pos">+{money(tot.i).replace('Rs ', 'Rs ')}</b></div>
        <div><span>{t_("Gaye")}</span><b className="neg">−{money(tot.o)}</b></div>
        <div><span>{t_("Farq")}</span><b className={tot.i - tot.o < 0 ? 'neg' : 'pos'}>{money(tot.i - tot.o)}</b></div>
      </div>
      <label className="search">
        <Search size={19} className="s-icon" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t_("Dhoondo: bijli, Ali, 5000...")} />
        {q && <button className="icon-btn s-clear" onClick={() => setQ('')} aria-label={t_("Saaf karo")}><X size={17} /></button>}
      </label>
      <div className="scroller">
        {[['all', t_("Sab")], ['expense', t_("Kharche")], ['income', t_("Aamdani")], ['transfer', t_("Transfer")], ['loan', t_("Qarz")], ['khata', t_("Khate se")]].map(([id, l]) => (
          <button key={id} className={'chip ghost' + (type === id ? ' on' : '')} onClick={() => setType(id)}>{l}</button>
        ))}
      </div>
      <div className="scroller">
        <button className={'chip' + (acc === 'all' ? ' on' : '')} onClick={() => setAcc('all')}>{t_("Sab accounts")}</button>
        {mine.accounts.filter((a) => !a.archived).map((a) => <button key={idOf(a)} className={'chip' + (acc === idOf(a) ? ' on' : '')} onClick={() => setAcc(idOf(a))}>{a.name}</button>)}
      </div>
      {shareSum.n > 0 && (
        <div className="share-sum">
          <div className="ss-top"><Users size={16} /><span>{t_("Khaton mein aap ka hissa")}</span><b>{money(shareSum.total)}</b></div>
          <div className="ss-parts">
            <span><i className="dot ok" />{t_("Aap ne diye")}{' '}<b>{money(shareSum.mine)}</b></span>
            <span><i className="dot ok2" />{t_("Chuka diya")}{' '}<b>{money(shareSum.cleared)}</b></span>
            <span><i className="dot due" />{t_("Baqi")}{' '}<b>{money(shareSum.due)}</b></span>
          </div>
          <small>{t_("Ye aap ka asal kharcha hai (khana, petrol...). Dost ko hisaab ke paise bhejna alag transfer hai, kharcha nahi.")}</small>
        </div>
      )}
      {list.length === 0 ? <div className="empty"><p>{t_("Is muddat mein kuch nahi mila.")}</p></div> : groupByDay(list).map((g) => {
        const n = dayNet(g.items);
        return (
          <section key={g.day} className="day-group">
            <h3><span>{dayLabel(g.day)}</span>{n !== 0 && <span className={n < 0 ? 'neg' : 'pos'}>{n > 0 ? '+' : '−'}{money(Math.abs(n)).replace('Rs ', '')}</span>}</h3>
            <div className="entries">{g.items.map((t, i) => (t.share ? <ShareRow key={idOf(t)} t={t} i={i} onOpen={onOpen} /> : <TxnRow key={idOf(t)} t={t} i={i} accounts={mine.accounts} contacts={mine.contacts} otherName={otherName} onOpen={onOpen} />))}</div>
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Khate (log) ---------------- */
const withPKR = (v, cur, rates) => { const p = cur !== 'PKR' ? toPKR(v, cur, rates) : null; return money(v, cur) + (p != null ? ` (≈ ${money(p)})` : ''); };
export function MeraPeople({ mine, people, dostKhate = [], me, rates = {}, onOpenContact, onNewContact, onOpenShared }) {
  const contacts = mine.contacts.filter((c) => !c.archived);
  const netOf = (k) => Math.round(((k.lene || 0) - (k.dene || 0)) * 100) / 100;
  const lineOf = (k) => { const n = netOf(k); if (!n) return t_("Hisaab barabar"); if (k.type === 'group') return n > 0 ? t_("Group mein {0} lene hain", money(n)) : t_("Group mein {0} dene hain", money(-n)); return n < 0 ? t_("Aap ne {0} dene hain", money(-n)) : t_("{0} ne aap ko {1} dene hain", k.name, money(n)); };
  return (
    <div className="screen">
      <header className="page-head row">
        <div><h1>{t_("Khate")}</h1><p className="muted">{t_("Kis ne kis ko kitna dena hai")}</p></div>
        <button className="btn ghost small-g" onClick={onNewContact}><Plus size={16} />{' '}{t_("Banda")}</button>
      </header>
      {dostKhate.map((k) => (
        <motion.button key={k.id} className="dosti-card" whileTap={{ scale: 0.98 }} onClick={() => onOpenShared(k.id)}>
          <span className="who-av" style={{ '--c': k.color }}>{k.name[0]}</span>
          <span className="entry-main">
            <span className="entry-title">{k.name} <span className="pill mute">{k.type === 'group' ? t_("Group") : t_("Dosti khata")}</span></span>
            <span className={'entry-sub ' + (!netOf(k) ? '' : netOf(k) < 0 ? 'neg' : 'pos')}>{lineOf(k)}</span>
          </span>
          <ChevronRight size={18} className="muted-i" />
        </motion.button>
      ))}
      {contacts.length === 0 ? (
        <div className="empty"><p>{t_("Kisi aur ko qarz diya ya liya? Banda jodo, phir har len-den tareekh ke saath yahan.")}</p><button className="btn primary" onClick={onNewContact}><Plus size={18} />{' '}{t_("Banda jodo")}</button></div>
      ) : (
        <div className="entries">
          {contacts.map((c) => {
            const l = people[idOf(c)] || { balance: {} };
            const bal = Object.entries(l.balance);
            return (
              <button key={idOf(c)} className="entry" onClick={() => onOpenContact(c)}>
                <span className="who-av sm" style={{ '--c': '#5B6BD8' }}>{c.name[0]}</span>
                <span className="entry-main">
                  <span className="entry-title">{c.name}</span>
                  <span className={'entry-sub ' + (bal[0]?.[1] > 0 ? 'pos' : bal.length ? 'neg' : '')}>{bal.length === 0 ? t_("Hisaab barabar") : bal.map(([cur, v]) => (v > 0 ? t_("Aap ko {0} dene hain", withPKR(v, cur, rates)) : t_("Aap ne {0} dene hain", withPKR(-v, cur, rates)))).join(', ')}</span>
                </span>
                <ChevronRight size={18} className="muted-i" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------- Sab len-den (search + filter) ---------------- */
export function AllTxns({ mine, allTx, otherName, onOpen }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [acc, setAcc] = useState('all');
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return [...(allTx || mine.ptx)].sort(sortTx).filter((t) => {
      if (type === 'khata' ? !t.synthetic : type !== 'all' && !(type === 'loan' ? ['lend', 'borrow', 'got_back', 'paid_back'].includes(t.type) : t.type === type)) return false;
      if (acc !== 'all' && t.accountId !== acc && t.toAccountId !== acc) return false;
      if (!ql) return true;
      const who = mine.contacts.find((c) => idOf(c) === t.contactId)?.name || '';
      return [t.note, catMeta(t).label, who, String(Math.round(Math.abs(t.amount)))].join(' ').toLowerCase().includes(ql);
    });
  }, [mine, allTx, q, type, acc]);
  return (
    <div className="all-tx">
      <label className="search">
        <Search size={19} className="s-icon" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t_("Dhoondo: bijli, Ali, 5000...")} />
        {q && <button className="icon-btn s-clear" onClick={() => setQ('')} aria-label={t_("Saaf karo")}><X size={17} /></button>}
      </label>
      <div className="scroller">
        {[['all', t_("Sab")], ['expense', t_("Kharche")], ['income', t_("Aamdani")], ['transfer', t_("Transfer")], ['loan', t_("Qarz")], ['khata', t_("Khate se")]].map(([id, l]) => (
          <button key={id} className={'chip ghost' + (type === id ? ' on' : '')} onClick={() => setType(id)}>{l}</button>
        ))}
      </div>
      <div className="scroller">
        <button className={'chip' + (acc === 'all' ? ' on' : '')} onClick={() => setAcc('all')}>{t_("Sab accounts")}</button>
        {mine.accounts.map((a) => <button key={idOf(a)} className={'chip' + (acc === idOf(a) ? ' on' : '')} onClick={() => setAcc(idOf(a))}>{a.name}</button>)}
      </div>
      {list.length === 0 ? <div className="empty"><p>{t_("Kuch nahi mila.")}</p></div> : groupByDay(list).map((g) => (
        <section key={g.day} className="day-group">
          <h3>{dayLabel(g.day)}</h3>
          <div className="entries">{g.items.map((t, i) => <TxnRow key={idOf(t)} t={t} i={i} accounts={mine.accounts} contacts={mine.contacts} otherName={otherName} onOpen={onOpen} />)}</div>
        </section>
      ))}
    </div>
  );
}

/* ---------------- Account ---------------- */
export function AccountDetail({ a, balance, mine, allTx, rates, otherName, onOpen, onAdjust, onEdit, onAdd }) {
  const key = idOf(a);
  const list = [...(allTx || mine.ptx)].filter((t) => t.accountId === key || t.toAccountId === key).sort(sortTx);
  const K = kindMeta(a.kind).icon;
  const pkr = a.currency !== 'PKR' ? toPKR(balance, a.currency, rates) : null;
  return (
    <div className="detail">
      <div className="detail-top">
        <span className="entry-icon big m-mv"><K size={24} /></span>
        <div>
          <p className="detail-amt">{money(balance, a.currency)}</p>
          <p className="detail-title">{a.name}</p>
          <p className="detail-date">{kindMeta(a.kind).label}{pkr != null ? `, ≈ ${money(pkr)}` : ''}</p>
        </div>
      </div>
      <div className="btn-row">
        <button className="btn ghost" onClick={() => onAdd('expense')}>{t_("Kharcha")}</button>
        <button className="btn ghost" onClick={() => onAdd('income')}>{t_("Aamdani")}</button>
        <button className="btn ghost" onClick={onAdjust}>{t_("Balance theek karo")}</button>
      </div>
      {list.length === 0 ? <p className="muted center">{t_("Is account mein abhi koi len-den nahi.")}</p> : groupByDay(list).map((g) => (
        <section key={g.day} className="day-group">
          <h3>{dayLabel(g.day)}</h3>
          <div className="entries">{g.items.map((t, i) => <TxnRow key={idOf(t)} t={t} i={i} accounts={mine.accounts} contacts={mine.contacts} otherName={otherName} onOpen={onOpen} />)}</div>
        </section>
      ))}
      <button className="btn ghost wide" onClick={onEdit}>{t_("Account badlo")}</button>
    </div>
  );
}

/* ---------------- Banda ---------------- */
// Har len-den ka rang aur matlab (aasaan alfaaz mein, +/− ki jagah)
const LEDGER_LOOK = {
  lend: { cls: 'lg-lend', Icon: ArrowUpRight }, got_back: { cls: 'lg-back', Icon: ArrowDownLeft },
  borrow: { cls: 'lg-borrow', Icon: ArrowDownLeft }, paid_back: { cls: 'lg-paid', Icon: ArrowUpRight },
};
const runText = (v, cur) => (Math.abs(v) < 0.005 ? t_("Barabar") : v > 0 ? t_("{0} lene", money(v, cur)) : t_("{0} dene", money(-v, cur)));

export function ContactDetail({ c, ledger, mine, rates = {}, onOpen, onAdd, onEdit, onRemind }) {
  const bal = Object.entries(ledger?.balance || {});
  const hist = [...(ledger?.history || [])].reverse();
  const tot = useMemo(() => {
    const r = { lend: 0, got_back: 0, borrow: 0, paid_back: 0 };
    for (const h of ledger?.history || []) if (h.currency === 'PKR' || !h.currency) r[h.type] = (r[h.type] || 0) + Math.abs(h.delta);
    return r;
  }, [ledger]);
  const owe = bal.find(([, x]) => x > 0);
  return (
    <div className="detail person">
      <section className={'p-hero' + (owe ? ' pos' : bal.length ? ' neg' : '')}>
        <span className="p-av">{c.name[0]}</span>
        <div className="p-hero-t">
          <b>{c.name}</b>
          {c.phone ? <small>{c.phone}</small> : null}
        </div>
        <div className="p-bal">
          {bal.length === 0 ? <><span>{t_("Hisaab")}</span><b>{t_("Barabar")}</b></> : bal.map(([cur, v]) => (
            <div key={cur}>
              <span>{v > 0 ? t_("Aap ko milne hain") : t_("Aap ne dene hain")}</span>
              <b>{money(Math.abs(v), cur)}</b>
              {cur !== 'PKR' && toPKR(v, cur, rates) != null && <small>≈ {money(Math.abs(toPKR(v, cur, rates)))}</small>}
            </div>
          ))}
        </div>
      </section>

      {owe && onRemind && (
        <button className="p-remind" onClick={() => onRemind(t_("Assalam o Alaikum {0},\nChhoti si yaad-dihani: mere hisaab se aap ki taraf {1} baqi hain.\nJab aasani ho, bhej dijiye. Shukriya!", c.name, money(owe[1], owe[0])), c.phone || '')}>
          <MessageCircle size={18} /><span><b>{t_("WhatsApp par yaad dilao")}</b><small>{c.phone ? c.phone : t_("Number nahi: bhejte waqt contact se chun lena")}</small></span><ChevronRight size={18} />
        </button>
      )}

      <div className="p-actions">
        {[['lend', t_("Qarz diya"), ArrowUpRight, 'lg-lend'], ['got_back', t_("Wapas mila"), ArrowDownLeft, 'lg-back'], ['borrow', t_("Qarz liya"), ArrowDownLeft, 'lg-borrow'], ['paid_back', t_("Wapas diya"), ArrowUpRight, 'lg-paid']].map(([t, l, I, cls]) => (
          <button key={t} className={cls} onClick={() => onAdd(t)}><span><I size={18} /></span>{l}</button>
        ))}
      </div>

      {(tot.lend > 0 || tot.borrow > 0) && (
        <div className="p-stats">
          {tot.lend > 0 && <div><span>{t_("Kul diya")}</span><b>{money(tot.lend)}</b><small>{t_("Wapas mila {0}", money(tot.got_back))}</small></div>}
          {tot.borrow > 0 && <div><span>{t_("Kul liya")}</span><b>{money(tot.borrow)}</b><small>{t_("Wapas diya {0}", money(tot.paid_back))}</small></div>}
        </div>
      )}

      <h3 className="p-h">{t_("Len-den ki history")}</h3>
      {hist.length === 0 ? <p className="muted center">{t_("Abhi koi len-den nahi.")}</p> : (
        <div className="p-timeline">
          {hist.map((h, i) => {
            const L = LEDGER_LOOK[h.type] || LEDGER_LOOK.lend;
            return (
              <motion.button key={idOf(h)} className={'p-row ' + L.cls} onClick={() => onOpen(h)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.025 }}>
                <span className="p-dot"><L.Icon size={16} /></span>
                <span className="p-main">
                  <b>{TYPES[h.type].label}{!h.accountId ? <em className="p-tag">{t_("Purana")}</em> : null}</b>
                  <small>{shortDay(h.date)}{h.note ? ' · ' + h.note : ''}</small>
                </span>
                <span className="p-side">
                  <b>{money(Math.abs(h.delta), h.currency)}</b>
                  <small>{t_("Hisaab: {0}", runText(h.running, h.currency))}</small>
                </span>
              </motion.button>
            );
          })}
        </div>
      )}
      <button className="btn ghost wide" onClick={onEdit}>{t_("Naam / phone badlo")}</button>
    </div>
  );
}
