// Naya / badla hua account: pehle qisam, phir bank / wallet / exchange ki fehrist se chuno, phir naam aur raqam
import { t_ } from '../i18n.js';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, ChevronLeft, Check, PenLine } from 'lucide-react';
import { DeleteButton } from '../components/Forms';
import { KINDS, CURRENCIES, kindMeta } from './meta';
import { BY_KIND, instOf, initials, accName } from './institutions';

const KIND_TEXT = {
  cash: t_("Jeb, ghar, dollar cash"),
  bank: t_("HBL, Meezan, UBL... sab banks"),
  wallet: t_("JazzCash, Easypaisa, SadaPay..."),
  crypto: t_("Binance, Bybit, forex, Payoneer"),
  other: t_("Qaumi bachat, committee, sona..."),
};
const KIND_LABEL = { crypto: t_("Crypto / dollar"), other: t_("Bachat / kuch aur") };
const PURPOSES = [['daily', t_("Roz ka kharcha")], ['savings', t_("Bachat")], ['emergency', t_("Emergency fund")], ['invest', t_("Invest")]];

export function InstBadge({ name, kind, size = 42 }) {
  const i = instOf(name);
  if (!i) { const K = kindMeta(kind).icon; return <span className={'acc-ic k-' + (kind || 'other')} style={{ width: size, height: size }}><K size={Math.round(size * 0.45)} /></span>; }
  return <span className="inst-badge" style={{ '--ib': i.color, width: size, height: size, fontSize: Math.round(size * (initials(i.code).length > 3 ? 0.25 : initials(i.code).length > 2 ? 0.29 : 0.34)) }}>{initials(i.code)}</span>;
}

function Picker({ kind, onPick, onCustom, onBack }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return BY_KIND[kind].filter((i) => !ql || i.code.toLowerCase().includes(ql) || i.name.toLowerCase().includes(ql));
  }, [kind, q]);
  const groups = [...new Set(list.map((i) => i.group))];
  return (
    <div className="ip">
      <div className="ip-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={t_("Wapas")}><ChevronLeft size={20} /></button>
        <label className="search ip-search">
          <Search size={18} className="s-icon" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === 'bank' ? t_("Bank dhoondo: HBL, Meezan...") : t_("Dhoondo...")} />
          {q && <button type="button" className="icon-btn s-clear" onClick={() => setQ('')} aria-label={t_("Saaf karo")}><X size={16} /></button>}
        </label>
      </div>
      <button type="button" className="ip-custom" onClick={() => onCustom(q.trim())}><span className="ip-plus"><PenLine size={17} /></span><span><b>{q.trim() ? t_("\"{0}\" naam se banao", q.trim()) : t_("Apna naam likho")}</b><small>{t_("Fehrist mein nahi? Khud likh lo")}</small></span></button>
      {groups.map((g) => (
        <section key={g} className="ip-group">
          <h4>{g}</h4>
          <div className="ip-list">
            {list.filter((i) => i.group === g).map((i, n) => (
              <motion.button type="button" key={i.code} className="ip-item" whileTap={{ scale: 0.98 }} onClick={() => onPick(i)}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(n, 10) * 0.015 }}>
                <span className="inst-badge" style={{ '--ib': i.color, fontSize: initials(i.code).length > 3 ? 11 : initials(i.code).length > 2 ? 12.5 : 14 }}>{initials(i.code)}</span>
                <span className="ip-t"><b>{i.code}</b><small>{i.name}</small></span>
                {i.badge ? <em className="ip-badge">{i.badge}</em> : i.currency !== 'PKR' ? <em className="ip-cur">{i.currency}</em> : null}
              </motion.button>
            ))}
          </div>
        </section>
      ))}
      {!list.length && <p className="hint center">{t_("Kuch nahi mila. Upar \"naam se banao\" dabao.")}</p>}
    </div>
  );
}

export default function AccountForm({ initial, onSave, onDelete }) {
  const [step, setStep] = useState(initial ? 'details' : 'kind');
  const [name, setName] = useState(initial?.name || '');
  const [kind, setKind] = useState(initial?.kind || 'cash');
  const [currency, setCurrency] = useState(initial?.currency || 'PKR');
  const [opening, setOpening] = useState(initial ? String(initial.opening ?? 0) : '');
  const [purpose, setPurpose] = useState(initial?.purpose || 'daily');
  const [custom, setCustom] = useState(false);
  const submit = (e) => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), kind, currency, opening: Number(opening) || 0, archived: !!initial?.archived, purpose }); };
  const pick = (i) => { setName(accName(i)); setKind(i.kind); if (!initial) setCurrency(i.currency); setCustom(false); setStep('details'); };
  const inst = instOf(name);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === 'kind' && (
        <motion.div key="kind" className="ak" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
          <p className="hint">{t_("Paise kahan hain?")}</p>
          {KINDS.map((k, i) => {
            const I = k.icon;
            return (
              <motion.button type="button" key={k.id} className={'ak-card k-' + k.id} whileTap={{ scale: 0.97 }} onClick={() => { setKind(k.id); setStep('pick'); }}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <span className="acc-ic"><I size={22} /></span>
                <span><b>{KIND_LABEL[k.id] || k.label}</b><small>{KIND_TEXT[k.id]}</small></span>
              </motion.button>
            );
          })}
        </motion.div>
      )}
      {step === 'pick' && (
        <motion.div key="pick" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }}>
          <Picker kind={kind} onPick={pick} onBack={() => setStep(initial ? 'details' : 'kind')} onCustom={(q) => { setName(q); setCustom(true); setStep('details'); }} />
        </motion.div>
      )}
      {step === 'details' && (
        <motion.form key="details" className="form" onSubmit={submit} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }}>
          <button type="button" className="ad-head" onClick={() => setStep('pick')}>
            <InstBadge name={name} kind={kind} size={48} />
            <span><b>{inst ? inst.code : name || t_("Naya account")}</b><small>{inst ? inst.name : (KIND_LABEL[kind] || kindMeta(kind).label)}</small></span>
            <em>{t_("Badlo")}</em>
          </button>
          <label className="custom-one">
            <span>{t_("Account ka naam")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t_("jaise Meezan - tankhwah")} autoFocus={custom} />
          </label>
          <div className="field">
            <span className="field-label">{t_("Currency")}</span>
            {initial ? <p className="hint">{currency}{t_(": purane account ki currency nahi badal sakti (hisaab ghalat ho jayega). Doosri currency chahiye to naya account banao.")}</p> : (
              <div className="chips wrap">
                {CURRENCIES.map((c) => <button type="button" key={c} className={'chip' + (currency === c ? ' on' : '')} onClick={() => setCurrency(c)}>{c}</button>)}
              </div>
            )}
          </div>
          <div className="field">
            <span className="field-label">{t_("Ye account kis kaam ka?")}</span>
            <div className="chips wrap">
              {PURPOSES.map(([id, l]) => <button type="button" key={id} className={'chip' + (purpose === id ? ' on' : '')} onClick={() => setPurpose(id)}>{l}</button>)}
            </div>
            {purpose === 'emergency' && <p className="hint">{t_("Money Manager is ke paise ko emergency fund ginega (mushkil waqt ke liye, roz ke kharche ke liye nahi).")}</p>}
          </div>
          <label className="custom-one">
            <span>{initial ? t_("Shuru ki raqam") : t_("Abhi is mein kitne hain?")} ({currency})</span>
            <input inputMode="decimal" value={opening} placeholder="0" onChange={(e) => { const v = e.target.value.replace(/[^\d.-]/g, ''); setOpening((v.startsWith('-') ? '-' : '') + v.replace(/-/g, '')); }} />
          </label>
          {initial && <p className="hint">{t_("Balance theek karna ho to account khol kar \"Balance theek karo\" dabao, taake purana hisaab na badle.")}</p>}
          <div className="form-actions">
            {initial && <DeleteButton onDelete={onDelete} />}
            <button className="btn primary" disabled={!name.trim()}><Check size={17} /> {initial ? t_("Tabdeeli save karo") : t_("Account banao")}</button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
