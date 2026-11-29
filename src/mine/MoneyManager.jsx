// Money Manager: har hafte ka hisaab, mahine ka andaza, paison ka plan, emergency fund, aur AI ka mashwara.
// Saare numbers phone par bante hain (coach.js). AI hafte mein ek dafa sirf in numbers ko samjhata hai.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, TrendingUp, TrendingDown, ShieldCheck, AlertTriangle, Lightbulb, ThumbsUp, ChevronRight, RefreshCw, Wallet, HandCoins, Target, CalendarClock } from 'lucide-react';
import { api, LS } from '../lib';
import { money, catInfo } from './meta';
import { coachFacts, dayName } from './coach';
import { Ring } from './charts';

const fill = (text, cat) => (cat ? text.replace('{cat}', catInfo(cat).label) : text);
const TONE = { good: ThumbsUp, warn: AlertTriangle, tip: Lightbulb };
const short = (v) => (v >= 1e5 ? (v / 1000).toFixed(0) + 'k' : v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(v)));

// Hafte ka AI mashwara: phone par yaad (is hafte ka ho to server ko dobara nahi poochte)
function useCoachNote(coach, me, online) {
  const week = coach.week.from;
  const saved = LS.get('khata.coach');
  const fresh = saved?.me === me && saved?.week === week ? saved : null;
  const [note, setNote] = useState(fresh?.note || null);
  const [st, setSt] = useState({ busy: false, err: '', canAgain: fresh?.canAgain ?? true });
  const ask = async (again = false) => {
    if (st.busy) return;
    setSt((s) => ({ ...s, busy: true, err: '' }));
    try {
      const r = await api('/ai/coach', { method: 'POST', body: { week, again, facts: coachFacts(coach, (id) => catInfo(id).label) } });
      const n = { headline: r.headline, points: r.points };
      setNote(n); LS.set('khata.coach', { me, week, note: n, canAgain: r.canAgain });
      setSt({ busy: false, err: '', canAgain: r.canAgain });
    } catch (e) { setSt((s) => ({ ...s, busy: false, err: e.message || 'AI abhi nahi chala' })); }
  };
  // Naya hafta: khud ek dafa (data ho aur net ho)
  // (har phone par hafte mein sirf ek khud-koshish: AI band ho ya fail ho to har dafa page kholne par server ko na poocho)
  useEffect(() => {
    if (fresh || !online || !coach.hasData || LS.get('khata.coachOff') || LS.get('khata.coachTry') === me + week) return;
    LS.set('khata.coachTry', me + week); ask(false);
  }, [week, me, online]); // eslint-disable-line react-hooks/exhaustive-deps
  return { note: fresh?.note || note, ...st, ask };
}

function WeekCard({ c }) {
  const w = c.week;
  const max = Math.max(1, ...w.weeks.map((x) => x.v));
  const up = w.change != null && w.change > 0;
  return (
    <div className="mm-card mm-week">
      <div className="mm-week-top">
        <div>
          <span className="mm-k">Is hafte ({w.day} din)</span>
          <b className="mm-big">{money(w.spent)}</b>
          {w.change != null ? <em className={'mm-chg ' + (up ? 'up' : 'down')}>{up ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {Math.abs(w.change)}% {up ? 'zyada' : 'kam'}<small> pichle hafte ke itne dinon se</small></em>
            : <em className="mm-chg">Pichle hafte ka muqabla abhi nahi</em>}
        </div>
        <div className="mm-mini" aria-label="Pichle 8 hafte">
          {w.weeks.map((x) => (
            <span key={x.from} className={x.now ? 'now' : ''} title={`${x.from}: ${money(x.v)}`}>
              <motion.i initial={{ height: 0 }} animate={{ height: Math.max(4, (x.v / max) * 100) + '%' }} transition={{ duration: 0.5 }} />
            </span>
          ))}
        </div>
      </div>
      {w.top.length > 0 && (
        <div className="mm-tops">
          {w.top.map((x) => { const I = catInfo(x.id).icon; return <span key={x.id}><I size={13} /> {catInfo(x.id).label} <b>{short(x.v)}</b></span>; })}
        </div>
      )}
      <p className="mm-foot">4 hafton ka average: {money(w.avg4)} / hafta</p>
    </div>
  );
}

function MonthCard({ c, onBudget }) {
  const m = c.month;
  const has = m.budget > 0;
  const scale = Math.max(m.budget || 0, m.projected, m.spent, 1) * 1.05;
  const pct = (v) => Math.min(100, (v / scale) * 100) + '%';
  const tone = !has ? '' : m.spent > m.budget ? 'over' : m.projected > m.budget ? 'warn' : 'ok';
  return (
    <div className="mm-card">
      <header className="mm-h"><CalendarClock size={17} /><b>Mahine ka andaza</b><small>{m.daysLeft} din baqi</small></header>
      <div className="mm-track">
        <motion.i className={'mm-spent ' + tone} initial={{ width: 0 }} animate={{ width: pct(m.spent) }} transition={{ duration: 0.6 }} />
        <motion.i className={'mm-proj ' + tone} initial={{ width: 0 }} animate={{ width: pct(m.projected) }} transition={{ duration: 0.8 }} />
        {has && <span className="mm-limit" style={{ left: pct(m.budget) }} />}
      </div>
      <div className="mm-legend">
        <span><i className={'d-spent ' + tone} /> Ab tak <b>{money(m.spent)}</b></span>
        <span><i className={'d-proj ' + tone} /> Andaza <b>{money(m.projected)}</b></span>
        {has && <span><i className="d-lim" /> Had <b>{money(m.budget)}</b></span>}
      </div>
      {has ? (
        m.over > 0 ? <p className="mm-msg over">Budget {money(m.over)} se paar ho chuka.</p>
          : m.fixedPush ? <p className="mm-msg warn">Pakke kharche ({money(m.fixedLeft)}) aate hi budget paar. Abhi se hath roko.</p>
            : m.crossDate ? <p className="mm-msg warn">Is raftar se budget <b>{dayName(m.crossDate, c.t)}</b> paar hoga. Roz <b>{money(m.safePerDay)}</b> tak rakho to bach jaoge.</p>
              : <p className="mm-msg ok">Theek ja rahe ho. Roz {money(m.safePerDay)} tak kharch kar sakte ho.</p>
      ) : <button className="mm-link" onClick={onBudget}><Target size={15} /> Budget rakho to bataunga kis din had paar hogi <ChevronRight size={15} /></button>}
      {m.fixedLeft > 0 && !m.fixedPush && <p className="mm-foot">Andaze mein har mahine wale pakke kharche ({c.fixed.map((f) => catInfo(f.id).label).join(', ')}) ke {money(m.fixedLeft)} bhi shamil hain.</p>}
    </div>
  );
}

const PLAN = [
  ['needs', 'Zaroori kharcha', '#17584A'], ['wants', 'Shauq / baqi', '#3A9BDC'], ['debt', 'Qarz chukana', '#E5604D'],
  ['emergency', 'Emergency fund', '#E0A021'], ['save', 'Bachat', '#1E8F5F'], ['invest', 'Invest', '#8B5CF6'],
];
function PlanCard({ c }) {
  const p = c.plan;
  if (!p) return null;
  const parts = PLAN.filter(([k]) => p[k] > 0);
  return (
    <div className="mm-card">
      <header className="mm-h"><Wallet size={17} /><b>Har mahine ka plan</b><small>aamdani {money(p.income)}</small></header>
      <div className="mm-stack">
        {parts.map(([k, , col]) => <motion.i key={k} style={{ background: col }} initial={{ width: 0 }} animate={{ width: (p[k] / p.income) * 100 + '%' }} transition={{ duration: 0.7 }} />)}
      </div>
      <div className="mm-plan">
        {parts.map(([k, l, col]) => (
          <div key={k}><i style={{ background: col }} /><span>{l}</span><b>{money(p[k])}</b><small>{p[k] / p.income < 0.01 ? '<1%' : Math.round((p[k] / p.income) * 100) + '%'}</small></div>
        ))}
      </div>
      {c.leftThisMonth != null && (
        <p className={'mm-msg ' + (c.leftThisMonth < 0 ? 'over' : 'ok')}>
          {c.leftThisMonth < 0 ? <>Andaza: is mahine <b>{money(-c.leftThisMonth)}</b> kam pareinge.</> : <>Andaza: is mahine <b>{money(c.leftThisMonth)}</b> bachenge.</>}
        </p>
      )}
      <p className="mm-foot">Zaroori = khana, sauda, kiraya, bill, safar, dawai waghera (pichle mahinon ka average). Pehle emergency fund, phir invest.</p>
    </div>
  );
}

function FundCard({ c, onAccounts }) {
  const f = c.ef;
  return (
    <div className="mm-card mm-fund">
      <Ring pct={f.pct / 100} size={92} stroke={10} tone={f.pct >= 100 ? 'ok' : f.pct >= 40 ? 'warn' : 'over'}>
        <b>{f.pct}%</b><small>fund</small>
      </Ring>
      <div className="mm-fund-t">
        <header className="mm-h"><ShieldCheck size={17} /><b>Emergency fund</b></header>
        {f.target > 0 ? <p><span><b>{money(f.have)}</b> / {money(f.target)}</span><small>{f.months} mahine ka zaroori kharcha. Abhi {f.covered} mahine ka.</small></p>
          : <p><small>Thora kharcha likho, phir fund ka nishana banega.</small></p>}
        {!f.marked && <button className="mm-link" onClick={onAccounts}>Kisi account ko "Emergency" chuno <ChevronRight size={15} /></button>}
        {(c.savings.savings > 0 || c.savings.invest > 0) && <p className="mm-foot">Bachat {money(c.savings.savings)}{c.savings.invest > 0 ? `, invest ${money(c.savings.invest)}` : ''}</p>}
      </div>
    </div>
  );
}

function AiCard({ c, me, online }) {
  const n = useCoachNote(c, me, online);
  return (
    <div className="mm-card mm-ai">
      <header className="mm-h"><Sparkles size={17} /><b>AI ka mashwara</b><small>har hafte naya</small></header>
      {n.note ? (
        <>
          {n.note.headline && <p className="mm-ai-head">{n.note.headline}</p>}
          <ul className="mm-points">
            {n.note.points.map((p, i) => { const I = TONE[p.tone] || Lightbulb; return <li key={i} className={p.tone}><I size={15} /><span>{p.text}</span></li>; })}
          </ul>
          {n.canAgain && online && <button className="mm-link" disabled={n.busy} onClick={() => n.ask(true)}><RefreshCw size={14} className={n.busy ? 'spin' : ''} /> Naye hisaab se dobara banao</button>}
        </>
      ) : n.busy ? <p className="mm-wait"><span className="dots"><i /><i /><i /></span> Is hafte ka hisaab parh raha hoon...</p>
        : !c.hasData ? <p className="mm-foot">Kuch din ka kharcha likho, phir har hafte mashwara milega.</p>
          : !online ? <p className="mm-foot">Internet aate hi is hafte ka mashwara banega.</p>
            : <>{n.err && <p className="mm-foot">{n.err}</p>}<button className="btn ghost wide" onClick={() => n.ask(false)}><Sparkles size={16} /> Is hafte ka mashwara lo</button></>}
      <p className="mm-foot">AI ko sirf jama raqam jati hai, aap ke notes ya logon ke naam nahi.</p>
    </div>
  );
}

export default function MoneyManager({ coach, me, online, onBudget, onAccounts, compact }) {
  const c = coach;
  const tips = useMemo(() => c.tips.slice(0, compact ? 3 : 8), [c.tips, compact]);
  return (
    <section className="mm">
      <header className="mm-title"><span><Sparkles size={18} /></span><div><h2>Money Manager</h2><p>Har hafte aap ke paison ka hisaab aur agla qadam</p></div></header>
      <WeekCard c={c} />
      <MonthCard c={c} onBudget={onBudget} />
      {tips.length > 0 && (
        <div className="mm-card">
          <header className="mm-h"><Lightbulb size={17} /><b>Abhi kya karein</b></header>
          <ul className="mm-points">
            {tips.map((p) => { const I = TONE[p.tone]; return <li key={p.key} className={p.tone}><I size={15} /><span>{fill(p.text, p.cat)}</span></li>; })}
          </ul>
        </div>
      )}
      {!compact && <AiCard c={c} me={me} online={online} />}
      {!compact && <PlanCard c={c} />}
      {!compact && <FundCard c={c} onAccounts={onAccounts} />}
      {!compact && (c.debt.dene > 0 || c.debt.lene > 0) && (
        <div className="mm-card mm-debt">
          <header className="mm-h"><HandCoins size={17} /><b>Qarz aur khate</b></header>
          <div className="mstats"><div><span>Aap ne dene</span><b className="neg">{money(c.debt.dene)}</b></div><div><span>Aap ko milne</span><b className="pos">{money(c.debt.lene)}</b></div></div>
        </div>
      )}
    </section>
  );
}
