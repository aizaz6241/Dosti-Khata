// Budget ka poora page: mahine ki had, hafta-waar, har category, bachat ka nishana, emergency fund, pichle mahine
import { t_ } from '../i18n.js';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Target, Pencil, Wand2, PiggyBank, ShieldCheck, ChevronRight, CalendarRange, AlertTriangle, Check } from 'lucide-react';
import { money, catInfo } from './meta';
import { Ring } from './charts';
import { monthName, monthShort } from '../lib';
import { dayName } from './coach';
import { addDays } from '../../server/money.js';

const lvl = (spent, lim, warn = 80) => (spent > lim ? 'over' : spent > (lim * warn) / 100 ? 'warn' : 'ok');
const up500 = (v) => Math.ceil(v / 500) * 500;

// Pichle 3 mahinon ki aadat se budget ka mashwara
export function suggestBudget(reportFor, monthKey) {
  const ks = [1, 2, 3].map((n) => { const [y, m] = monthKey.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); });
  const rs = ks.map((k) => reportFor(k)).filter((r) => r.spent > 0);
  if (!rs.length) return null;
  const cats = {};
  for (const r of rs) for (const [id, v] of Object.entries(r.byCat)) cats[id] = (cats[id] || 0) + v / rs.length;
  const catBudgets = Object.fromEntries(Object.entries(cats).filter(([, v]) => v >= 500).map(([id, v]) => [id, up500(v)]));
  const avg = rs.reduce((a, r) => a + r.spent, 0) / rs.length;
  return { budget: Math.round((avg * 0.95) / 1000) * 1000 || up500(avg), catBudgets, months: rs.length }; // 5% kam: thori bachat
}

function WeeksOfMonth({ c, budget }) {
  const m = c.month;
  const weeks = [];
  let f = m.from;
  while (f <= m.to) {
    const wdN = (new Date(f + 'T00:00:00Z').getUTCDay() + 6) % 7;
    let to = addDays(f, 6 - wdN); if (to > m.to) to = m.to;
    let v = 0; for (const [d, x] of Object.entries(m.byDay)) if (d >= f && d <= to) v += x;
    const days = (Date.parse(to) - Date.parse(f)) / 864e5 + 1;
    weeks.push({ f, to, v: Math.round(v), lim: budget > 0 ? Math.round((budget * days) / m.daysIn) : 0, now: c.t >= f && c.t <= to, future: f > c.t });
    f = addDays(to, 1);
  }
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.v, w.lim)));
  return (
    <div className="bp-weeks">
      {weeks.map((w, i) => (
        <div key={w.f} className={'bp-wk' + (w.now ? ' now' : '') + (w.future ? ' fut' : '')}>
          <span className="bp-wk-bar">
            {w.lim > 0 && <em style={{ bottom: (w.lim / max) * 100 + '%' }} />}
            <motion.i className={w.lim && w.v > w.lim ? 'over' : ''} initial={{ height: 0 }} animate={{ height: (w.v / max) * 100 + '%' }} transition={{ duration: 0.5, delay: i * 0.05 }} />
          </span>
          <b>{w.v ? money(w.v).replace('Rs ', '') : '–'}</b>
          <small>{t_("Hafta {0}", i + 1)}</small>
        </div>
      ))}
    </div>
  );
}

export default function BudgetPage({ coach, budget, catBudgets = {}, prefs = {}, reportFor, onEdit, onSuggest, onSavePrefs, onAccounts }) {
  const c = coach; const m = c.month;
  const warn = Number(prefs.warnAt) || 80;
  const [goal, setGoal] = useState(prefs.saveGoal ? String(prefs.saveGoal) : '');
  const sug = useMemo(() => suggestBudget(reportFor, m.key), [reportFor, m.key]);
  const has = budget > 0 || Object.keys(catBudgets).length > 0;
  const left = budget - m.spent;
  const tone = budget > 0 ? lvl(m.spent, budget, warn) : 'ok';
  const unbudgeted = Object.entries(m.byCat).filter(([id]) => !catBudgets[id]).sort((a, b) => b[1] - a[1]);
  const hist = useMemo(() => {
    const out = []; const [y, mo] = m.key.split('-').map(Number);
    for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(y, mo - 1 - i, 1)); const k = d.toISOString().slice(0, 7); out.push({ k, v: Math.round(reportFor(k).spent) }); }
    return out;
  }, [reportFor, m.key]);
  const hMax = Math.max(1, budget, ...hist.map((h) => h.v));
  const saved = m.income - m.spent;
  const G = Number(goal) || 0;

  return (
    <div className="screen bp">
      <header className="page-head row">
        <div><h1>{t_("Budget")}</h1><p className="muted">{monthName(m.key)}, {m.daysLeft}{' '}{t_("din baqi")}</p></div>
        <button className="btn ghost small-g" onClick={onEdit}><Pencil size={15} /> {has ? t_("Badlo") : t_("Rakho")}</button>
      </header>

      {budget > 0 ? (
        <section className={'bp-hero ' + tone}>
          <Ring pct={m.spent / budget} size={128} stroke={12} tone={tone}>
            <b>{Math.round((m.spent / budget) * 100)}%</b><small>{t_("istemal")}</small>
          </Ring>
          <div className="bp-hero-t">
            <span>{t_("Kharch hua")}</span>
            <b>{money(m.spent)}</b>
            <small>{money(budget)}{' '}{t_("mein se")}</small>
            <em className={tone}>{left < 0 ? `${money(-left)} upar` : `${money(left)} baqi`}</em>
          </div>
          <div className="bp-hero-row">
            <div><span>{t_("Roz chala sakte")}</span><b>{m.daysLeft > 0 && left > 0 ? money(m.safePerDay) : '–'}</b></div>
            <div><span>{t_("Andaza (mahina)")}</span><b className={m.projected > budget ? 'neg' : ''}>{money(m.projected)}</b></div>
            <div><span>{t_("Roz ka avg")}</span><b>{money(Math.round(m.spent / Math.max(1, m.dayIdx)))}</b></div>
          </div>
          {m.over > 0 ? <p className="bp-alert over"><AlertTriangle size={15} />{' '}{t_("Had paar. Baqi mahina sirf zaroori kharcha.")}</p>
            : m.fixedPush ? <p className="bp-alert warn"><AlertTriangle size={15} />{' '}{t_("Pakke kharche (")}{money(m.fixedLeft)}{t_(") aate hi had paar ho jayegi.")}</p>
              : m.crossDate ? <p className="bp-alert warn"><AlertTriangle size={15} />{' '}{t_("Is raftar se had")}{' '}{dayName(m.crossDate, c.t)}{' '}{t_("paar hogi.")}</p>
                : <p className="bp-alert ok"><Check size={15} />{' '}{t_("Is raftar se budget ke andar rahoge.")}</p>}
        </section>
      ) : (
        <section className="bp-empty">
          <Target size={26} />
          <b>{t_("Mahine ka budget rakho")}</b>
          <p>{t_("Had rakho, phir har roz pata chalega kitna baqi hai, kis din had paar hogi, aur kahan hath rokna hai.")}</p>
          {sug ? <button className="btn primary wide" onClick={() => onSuggest(sug)}><Wand2 size={17} />{' '}{t_("Meri aadat se budget banao (")}{money(sug.budget)})</button> : null}
          <button className="btn ghost wide" onClick={onEdit}>{t_("Khud likho")}</button>
        </section>
      )}

      {budget > 0 && (
        <section className="panel">
          <header className="panel-head"><h2><CalendarRange size={17} />{' '}{t_("Hafta-waar")}</h2><p className="muted">{t_("Har hafte ki had (lakeer) ke muqable kharcha")}</p></header>
          <WeeksOfMonth c={c} budget={budget} />
        </section>
      )}

      <section className="panel">
        <header className="panel-head row2"><h2>{t_("Har category")}</h2><button className="text-btn" onClick={onEdit}>{t_("Had rakho")}</button></header>
        {m.cats.length === 0 && <p className="muted">{t_("Abhi kisi category ki had nahi. Khana, safar, kapray jaise kharchon ki alag had rakho.")}</p>}
        <div className="bp-cats">
          {m.cats.map((x) => {
            const I = catInfo(x.id).icon; const t = lvl(x.spent, x.lim, warn);
            const scale = Math.max(x.lim, x.proj, x.spent) * 1.05;
            return (
              <button key={x.id} className="bp-cat" onClick={onEdit}>
                <span className={'cbl-ic ' + t}><I size={16} /></span>
                <span className="bp-cat-m">
                  <span className="cbl-top"><b>{catInfo(x.id).label}</b><small className={t}>{x.spent > x.lim ? `${money(x.spent - x.lim)} upar` : `${money(x.lim - x.spent)} baqi`}</small></span>
                  <span className="bp-bar">
                    <motion.i className={'p ' + t} initial={{ width: 0 }} animate={{ width: Math.min(100, (x.proj / scale) * 100) + '%' }} />
                    <motion.i className={'s ' + t} initial={{ width: 0 }} animate={{ width: Math.min(100, (x.spent / scale) * 100) + '%' }} />
                    <em style={{ left: (x.lim / scale) * 100 + '%' }} />
                  </span>
                  <small className="cbl-sub">{money(x.spent)} / {money(x.lim)}{x.proj > x.lim && x.spent <= x.lim ? `, andaza ${money(x.proj)}` : ''}{x.crossDate ? t_(", had {0} khatam", dayName(x.crossDate, c.t)) : ''}</small>
                </span>
              </button>
            );
          })}
        </div>
        {unbudgeted.length > 0 && (
          <>
            <p className="cbl-h">{t_("Bina had ke kharche")}</p>
            <div className="bp-free">
              {unbudgeted.slice(0, 8).map(([id, v]) => { const I = catInfo(id).icon; return <span key={id}><I size={14} /> {catInfo(id).label} <b>{money(v)}</b></span>; })}
            </div>
          </>
        )}
        {sug && has && <button className="mm-link" onClick={() => onSuggest(sug)}><Wand2 size={15} />{' '}{t_("Pichle")}{' '}{sug.months}{' '}{t_("mahinon ki aadat se had dobara banao")}{' '}<ChevronRight size={15} /></button>}
      </section>

      <section className="panel">
        <header className="panel-head"><h2><PiggyBank size={17} />{' '}{t_("Bachat ka nishana")}</h2><p className="muted">{t_("Har mahine kitna bachana hai")}</p></header>
        <div className="bp-goal">
          <label className="cb-in"><span>{t_("Rs")}</span><input inputMode="numeric" value={goal} placeholder={t_("jaise 15000")} onChange={(e) => setGoal(e.target.value.replace(/[^\d]/g, ''))} aria-label={t_("Bachat ka nishana")} /></label>
          <button className="btn primary" disabled={(Number(goal) || 0) === (Number(prefs.saveGoal) || 0)} onClick={() => onSavePrefs({ saveGoal: Number(goal) || 0 }, t_("Nishana save ho gaya"))}>{t_("Save")}</button>
        </div>
        {G > 0 && (
          <>
            <div className="b-bar"><motion.i className={saved >= G ? '' : 'warn'} initial={{ width: 0 }} animate={{ width: Math.max(0, Math.min(100, (saved / G) * 100)) + '%' }} /></div>
            <p className="b-line">{m.income > 0 ? <>{t_("Is mahine abhi tak")}{' '}<b>{money(Math.max(0, saved))}</b>{' '}{t_("bache (aamdani")}{' '}{money(m.income)}{' '}{t_("− kharcha")}{' '}{money(m.spent)})</> : t_("Is mahine ki aamdani likho to bachat ka hisaab banega.")}</p>
            {m.income > 0 && c.leftThisMonth != null && <p className={'b-msg ' + (c.leftThisMonth >= G ? '' : 'warn')}>{c.leftThisMonth >= G ? t_("Andaza: mahine ke aakhir tak {0} bachenge. Nishana poora hoga.", money(Math.max(0, c.leftThisMonth))) : t_("Andaza: mahine ke aakhir tak {0} bachenge. Nishana se {1} kam.", money(Math.max(0, c.leftThisMonth)), money(G - Math.max(0, c.leftThisMonth)))}</p>}
          </>
        )}
      </section>

      <section className="panel">
        <header className="panel-head"><h2><ShieldCheck size={17} />{' '}{t_("Emergency fund")}</h2><p className="muted">{t_("Mushkil waqt ke liye kitne mahine ka zaroori kharcha alag rakhna hai")}</p></header>
        <div className="seg three">
          {[3, 6, 12].map((n) => <button key={n} type="button" className={'seg-opt plain' + (c.ef.months === n ? ' on' : '')} onClick={() => onSavePrefs({ efMonths: n }, t_("Save ho gaya"))}>{t_("{0} mahine", n)}</button>)}
        </div>
        <p className="b-line">{t_("Nishana")}{' '}<b>{money(c.ef.target)}</b>{t_(", abhi")}{' '}<b>{money(c.ef.have)}</b> ({c.ef.covered}{' '}{t_("mahine ka)")}</p>
        {!c.ef.marked && <button className="mm-link" onClick={onAccounts}>{t_("Bachat wale account ko \"Emergency\" chuno")}{' '}<ChevronRight size={15} /></button>}
      </section>

      <section className="panel">
        <header className="panel-head"><h2>{t_("Khabardaar kab karein")}</h2><p className="muted">{t_("Had ka kitna % hone par peela (warning)")}</p></header>
        <div className="seg three">
          {[70, 80, 90].map((n) => <button key={n} type="button" className={'seg-opt plain' + (warn === n ? ' on' : '')} onClick={() => onSavePrefs({ warnAt: n }, t_("Save ho gaya"))}>{n}%</button>)}
        </div>
      </section>

      <section className="panel">
        <header className="panel-head row2"><h2>{t_("Pichle 6 mahine")}</h2>{budget > 0 && <span className="legend"><i className="l-lim" />{' '}{t_("Abhi ki had")}</span>}</header>
        <div className="bp-hist">
          <div className="bp-hist-bars">
            {budget > 0 && <em style={{ bottom: (budget / hMax) * 100 + '%' }} />}
            {hist.map((h) => <span key={h.k} className={h.k === m.key ? 'now' : ''} title={money(h.v)}><motion.i className={budget > 0 && h.v > budget ? 'over' : ''} initial={{ height: 0 }} animate={{ height: (h.v / hMax) * 100 + '%' }} /></span>)}
          </div>
          <div className="bp-hist-lbl">{hist.map((h) => <small key={h.k}><b>{h.v ? money(h.v).replace('Rs ', '') : '–'}</b>{monthShort(h.k)}</small>)}</div>
        </div>
      </section>
    </div>
  );
}
