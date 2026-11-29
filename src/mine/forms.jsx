// Mera Hisaab ke forms: len-den, account, banda, rates
import { t_ } from '../i18n.js';
import { canPickContact, pickContact } from '../whatsapp';
import { Contact as ContactIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Check } from 'lucide-react';
import { AmountInput, DeleteButton, DateRow } from '../components/Forms';
import { today, nowTime, LS } from '../lib';
import { idOf } from '../../server/money.js';
import { EXPENSE, INCOME, KINDS, PRESETS, CURRENCIES, money, catList, CUSTOM_ICONS } from './meta';

const LOAN_SUB = [
  { id: 'lend', t: t_("Maine qarz diya"), s: t_("Woh mujhe wapas dega") },
  { id: 'got_back', t: t_("Mujhe wapas mila"), s: t_("Diye hue mein se") },
  { id: 'borrow', t: t_("Maine qarz liya"), s: t_("Main wapas dunga") },
  { id: 'paid_back', t: t_("Maine wapas diya"), s: t_("Liye hue mein se") },
];
const MAIN = [
  { id: 'expense', t: t_("Kharcha") },
  { id: 'income', t: t_("Aamdani") },
  { id: 'transfer', t: t_("Transfer") },
  { id: 'loan', t: t_("Qarz") },
];
const isLoan = (t) => ['lend', 'got_back', 'borrow', 'paid_back'].includes(t);

function QuickAccount({ onCreate, onDone }) {
  const [p, setP] = useState(PRESETS[0]);
  const [name, setName] = useState(PRESETS[0].name);
  const [opening, setOpening] = useState('');
  return (
    <div className="quick-new">
      <div className="chips wrap">
        {PRESETS.map((x) => <button type="button" key={x.name} className={'chip' + (name === x.name ? ' on' : '')} onClick={() => { setP(x); setName(x.name); }}>{x.name}</button>)}
      </div>
      <input className="text-field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t_("Account ka naam")} maxLength={40} />
      <label className="custom-one"><span>{t_("Abhi is mein kitne hain? (")}{p.currency})</span><input inputMode="decimal" value={opening} placeholder="0" onChange={(e) => setOpening(e.target.value.replace(/[^\d.]/g, ''))} /></label>
      <button type="button" className="btn primary" disabled={!name.trim()} onClick={() => onDone(onCreate({ name: name.trim(), kind: p.kind, currency: p.currency, opening: Number(opening) || 0 }))}>{t_("Account banao")}</button>
    </div>
  );
}

function AccountPick({ accounts, balances, value, onChange, label, exclude, onCreate }) {
  const list = accounts.filter((a) => !a.archived && idOf(a) !== exclude);
  const [adding, setAdding] = useState(false);
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="acc-pick">
        {list.map((a) => {
          const K = KINDS.find((k) => k.id === a.kind)?.icon || KINDS.at(-1).icon;
          const on = value === idOf(a);
          return (
            <motion.button type="button" key={idOf(a)} whileTap={{ scale: 0.96 }} className={'acc-opt k-' + (a.kind || 'other') + (on ? ' on' : '')} onClick={() => onChange(idOf(a))} aria-pressed={on}>
              <span className="ao-ic"><K size={17} /></span>
              <span className="ao-txt"><b>{a.name}</b><small>{money(balances[idOf(a)] || 0, a.currency)}</small></span>
              {on && <motion.span className="ao-check" initial={{ scale: 0 }} animate={{ scale: 1 }}><Check size={13} strokeWidth={3} /></motion.span>}
            </motion.button>
          );
        })}
        <button type="button" className={'acc-opt add' + (adding ? ' on' : '')} onClick={() => setAdding((v) => !v)}><span className="ao-ic"><Plus size={17} /></span><span className="ao-txt"><b>{t_("Naya account")}</b></span></button>
      </div>
      {adding && <QuickAccount onCreate={onCreate} onDone={(id) => { setAdding(false); onChange(id); }} />}
    </div>
  );
}

// Categories ka saaf grid + apni nayi category
const ICON_CHOICES = [t_("Tag"), 'Gamepad2', t_("Dumbbell"), t_("Baby"), 'PawPrint', t_("Wifi"), t_("Wrench"), 'BookOpen', t_("Music"), t_("Heart"), t_("Sparkles"), t_("Cigarette"), t_("Zap"), t_("Droplets"), t_("Bike"), t_("Gem"), t_("Camera"), t_("Gift"), t_("Plane"), t_("Coffee"), t_("Car"), t_("Laptop"), t_("Store"), t_("Dog")];
function CategoryGrid({ kind, value, onChange, onCreate }) {
  const list = catList(kind);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(t_("Tag"));
  const save = () => {
    const label = name.trim(); if (!label) return;
    const id = 'c_' + label.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) + Math.random().toString(36).slice(2, 6);
    onCreate({ id, label, icon, kind });
    onChange(id); setAdding(false); setName(''); setIcon(t_("Tag"));
  };
  return (
    <div className="field">
      <span className="field-label">{kind === 'income' ? t_("Kahan se aaye?") : t_("Kharche ki qisam")}</span>
      <div className="cat-grid" role="radiogroup" aria-label={t_("Qisam")}>
        {list.map((c) => {
          const Icon = c.icon; const on = value === c.id;
          return (
            <motion.button type="button" key={c.id} whileTap={{ scale: 0.93 }} role="radio" aria-checked={on} className={'cat-opt' + (on ? ' on' : '') + (kind === 'income' ? ' inc' : '')} onClick={() => onChange(c.id)}>
              <span className="co-ic"><Icon size={19} /></span><span className="co-l">{c.label}</span>
            </motion.button>
          );
        })}
        {onCreate && <button type="button" className={'cat-opt add' + (adding ? ' on' : '')} onClick={() => setAdding((v) => !v)}><span className="co-ic"><Plus size={19} /></span><span className="co-l">{t_("Nayi")}</span></button>}
      </div>
      {adding && (
        <motion.div className="quick-new new-cat" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          <input className="text-field" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'income' ? t_("Naam (jaise YouTube, kiraya mila)") : t_("Naam (jaise Gym, Cricket, Bike)")} maxLength={24} />
          <span className="field-label">{t_("Nishan chuno")}</span>
          <div className="icon-pick">
            {ICON_CHOICES.map((n) => { const I = CUSTOM_ICONS[n]; return <button type="button" key={n} className={icon === n ? 'on' : ''} onClick={() => setIcon(n)} aria-label={n}><I size={18} /></button>; })}
          </div>
          <button type="button" className="btn primary" disabled={!name.trim()} onClick={save}><Check size={17} />{' '}{t_("Category banao")}</button>
        </motion.div>
      )}
    </div>
  );
}

export function TxnForm({ initial, preset, accounts, contacts, balances, ledger = {}, rates = {}, onSave, onDelete, onCreateAccount, onCreateContact, onCreateCategory, onSettle }) {
  const [newPerson, setNewPerson] = useState(null);
  const startType = initial?.type || preset?.type || 'expense';
  const [type, setType] = useState(startType);
  const lastAcc = LS.get('khata.lastAcc');
  const firstAcc = accounts.find((a) => !a.archived && idOf(a) === lastAcc) || accounts.find((a) => !a.archived);
  const [accountId, setAccountId] = useState(initial?.accountId || preset?.accountId || (firstAcc ? idOf(firstAcc) : ''));
  const [toAccountId, setTo] = useState(initial?.toAccountId || '');
  const [amount, setAmount] = useState(initial ? String(Math.abs(initial.amount)) : '');
  const [adjSign, setAdjSign] = useState(initial?.type === 'adjust' && initial.amount < 0 ? -1 : 1);
  const [toAmount, setToAmount] = useState(initial?.toAmount != null ? String(initial.toAmount) : '');
  const [rate, setRate] = useState(initial?.rate ? String(initial.rate) : ''); // transfer ka apna rate
  const [category, setCategory] = useState(initial?.category || (startType === 'income' ? 'salary' : 'khana'));
  const [contactId, setContact] = useState(initial?.contactId || preset?.contactId || '');
  const [note, setNote] = useState(initial?.note || '');
  const [date, setDate] = useState(initial?.date || today());
  const [time, setTime] = useState(initial?.time || nowTime());
  // Purana qarz: pehle ka len-den, kisi account se paise nahi katenge
  const [old, setOld] = useState(initial ? isLoan(initial.type) && !initial.accountId : !accounts.some((a) => !a.archived));
  const [loanCur, setLoanCur] = useState(initial?.currency && !initial?.accountId ? initial.currency : 'PKR'); // bina account qarz: dollar waghera

  const acc = accounts.find((a) => idOf(a) === accountId);
  const toAcc = accounts.find((a) => idOf(a) === toAccountId);
  const cur = (isLoan(type) && old) ? loanCur : acc?.currency || 'PKR';
  const crossCur = type === 'transfer' && toAcc && toAcc.currency !== cur;
  // Rate hamesha "1 bahar wali currency = kitne PKR" (ya PKR na ho to 1 bhejne wali = kitni pohanchne wali)
  const toCur = toAcc?.currency || 'PKR';
  const fx = crossCur ? (cur !== 'PKR' ? cur : toCur) : null;
  const base = crossCur ? (cur === 'PKR' || toCur === 'PKR' ? 'PKR' : toCur) : null;
  const calcTo = (a, r) => { const A = Number(a) || 0, R = Number(r) || 0; if (!(A > 0 && R > 0)) return ''; const v = cur === fx ? A * R : A / R; return String(Math.round(v * 100) / 100); };
  const calcRate = (a, t) => { const A = Number(a) || 0, T = Number(t) || 0; if (!(A > 0 && T > 0)) return ''; const v = cur === fx ? T / A : A / T; return String(Math.round(v * 10000) / 10000); };
  const liveRate = fx && base === 'PKR' ? rates[fx] : null;
  const amt = Number(amount) || 0;
  const main = isLoan(type) ? 'loan' : type;
  const people = contacts.filter((c) => !c.archived);

  // Na-mumkin baatein pehle hi pakro: aage ki tareekh, account mein itne paise nahi, jitna qarz tha us se zyada wapas
  const was = initial && initial.accountId === accountId ? Math.abs(Number(initial.amount) || 0) : 0; // badalte waqt purani raqam wapas jama
  const accBal = acc ? (balances?.[accountId] || 0) + (['expense', 'lend', 'paid_back', 'transfer'].includes(initial?.type) ? was : 0) : 0;
  const goesOut = ['expense', 'lend', 'paid_back', 'transfer'].includes(type) && !(isLoan(type) && old);
  const owed = contactId ? (ledger[contactId]?.balance?.[cur] || 0) + (initial && initial.contactId === contactId ? (initial.type === 'got_back' ? 1 : initial.type === 'paid_back' ? -1 : 0) * Math.abs(initial.amount) : 0) : 0;
  const warnings = [];
  if (goesOut && acc && amt > 0 && amt > accBal + 0.005 && (acc.kind || 'cash') !== 'other') warnings.push(t_("{0} mein sirf {1} hain. Save karne par balance minus ({2}) ho jayega: account ya raqam check kar lo.", acc.name, money(accBal, cur), money(accBal - amt, cur)));
  if (type === 'got_back' && contactId && amt > 0 && amt > owed + 0.005) warnings.push(owed > 0 ? t_("{0} par sirf {1} baqi the. Zyada likha to ulta aap un ke dene daar ban jaoge.", who0(people, contactId), money(owed, cur)) : t_("{0} par aap ka koi qarz baqi nahi. Pakka \"wapas mila\"?", who0(people, contactId)));
  if (type === 'paid_back' && contactId && amt > 0 && amt > -owed + 0.005) warnings.push(-owed > 0 ? t_("Aap ne {0} ko sirf {1} dene the. Zyada likha to woh aap ke dene daar ban jayenge.", who0(people, contactId), money(-owed, cur)) : t_("Aap par {0} ka koi qarz baqi nahi. Pakka \"wapas diya\"?", who0(people, contactId)));

  const problem = date > today() ? t_("Aage ki tareekh nahi") : !(amt > 0) ? t_("Raqam likho")
    : !accountId && !isLoan(type) ? t_("Account chuno")
      : type === 'transfer' && !toAccountId ? t_("Kis account mein? chuno")
        : crossCur && !(Number(toAmount) > 0) ? t_("Pohanche kitne? likho")
          : isLoan(type) && !contactId ? t_("Kis ke saath? chuno") : '';

  const submit = (e) => {
    e.preventDefault();
    if (problem) return;
    if (accountId && !(isLoan(type) && old)) LS.set('khata.lastAcc', accountId);
    const noAcc = isLoan(type) && old;
    const body = { type, amount: type === 'adjust' ? adjSign * amt : amt, accountId: noAcc ? '' : accountId, note, date, time };
    if (noAcc) { body.old = true; body.currency = loanCur; }
    if (type === 'expense' || type === 'income') body.category = category;
    if (type === 'transfer') { body.toAccountId = toAccountId; body.toAmount = crossCur ? Number(toAmount) : amt; if (crossCur && Number(rate) > 0) body.rate = Number(rate); }
    if (isLoan(type)) body.contactId = contactId;
    onSave(body);
  };

  const who = people.find((c) => idOf(c) === contactId)?.name || 'woh';

  return (
    <form className="form" onSubmit={submit}>
      {!initial && type !== 'adjust' && (
        <div className="type-tabs" role="tablist">
          {MAIN.map((m) => (
            <button type="button" key={m.id} role="tab" aria-selected={main === m.id} className={'tt' + (main === m.id ? ' on' : '')}
              onClick={() => { setType(m.id === 'loan' ? 'lend' : m.id); if (m.id === 'income') setCategory('salary'); if (m.id === 'expense') setCategory('khana'); }}>
              {m.t}
            </button>
          ))}
        </div>
      )}

      {isLoan(type) && (
        <div className="split-grid">
          {LOAN_SUB.map((o) => (
            <button type="button" key={o.id} className={'split-opt' + (type === o.id ? ' on' : '')} onClick={() => setType(o.id)} aria-pressed={type === o.id}>
              <strong>{o.t}</strong><small>{o.s}</small>
            </button>
          ))}
        </div>
      )}

      {type === 'adjust' && (
        <div className="seg two">
          <button type="button" className={'seg-opt' + (adjSign > 0 ? ' on plain' : '')} onClick={() => setAdjSign(1)}>{t_("Zyada nikle (+)")}</button>
          <button type="button" className={'seg-opt' + (adjSign < 0 ? ' on plain' : '')} onClick={() => setAdjSign(-1)}>{t_("Kam nikle (−)")}</button>
        </div>
      )}

      <AmountInput label={type === 'transfer' ? t_("Kitne bheje?") : null} value={amount} onChange={(v) => { setAmount(v); if (crossCur && Number(rate) > 0) setToAmount(calcTo(v, rate)); }} autoFocus={!initial} cur={cur === 'PKR' ? t_("Rs") : cur} />

      {isLoan(type) && (
        <div className="field">
          <span className="field-label">{t_("Kis ke saath?")}</span>
          <div className="person-pick">
            {people.map((c) => (
              <motion.button type="button" key={idOf(c)} whileTap={{ scale: 0.95 }} className={'person-opt' + (contactId === idOf(c) ? ' on' : '')} onClick={() => setContact(idOf(c))}>
                <span className="po-av">{c.name[0]}</span><span className="po-n">{c.name}</span>
              </motion.button>
            ))}
            <button type="button" className={'person-opt add chip ghost' + (newPerson != null ? ' on' : '')} onClick={() => setNewPerson(newPerson == null ? '' : null)}><span className="po-av"><Plus size={15} /></span><span className="po-n">{t_("Naya banda")}</span></button>
          </div>
          {newPerson != null && (
            <div className="quick-new row">
              <input className="text-field" autoFocus value={newPerson} onChange={(e) => setNewPerson(e.target.value)} placeholder={t_("Naam (jaise Ali bhai)")} maxLength={40} />
              <button type="button" className="btn primary" disabled={!newPerson.trim()} onClick={() => { const id = onCreateContact({ name: newPerson.trim() }); setContact(id); setNewPerson(null); }}>{t_("Jodo")}</button>
            </div>
          )}
        </div>
      )}

      {isLoan(type) && (
        <div className="field">
          <span className="field-label">{t_("Ye kab ka hai?")}</span>
          <div className="seg two" role="radiogroup">
            <button type="button" role="radio" aria-checked={!old} className={'seg-opt plain' + (!old ? ' on' : '')} onClick={() => setOld(false)}>{t_("Abhi ka")}</button>
            <button type="button" role="radio" aria-checked={old} className={'seg-opt plain' + (old ? ' on' : '')} onClick={() => setOld(true)}>{t_("Purana / bina account")}</button>
          </div>
          {old && <p className="hint">{t_("Kisi account se paise nahi katenge, sirf bande ke khate mein likha jayega. Asal tareekh neeche daal do (yaad na ho to aaj ki theek hai).")}</p>}
          {old && (
            <>
              <span className="field-label">{t_("Qarz kis currency mein?")}</span>
              <div className="chips wrap cur-pick">
                {CURRENCIES.map((c) => <button type="button" key={c} className={'chip' + (loanCur === c ? ' on' : '')} onClick={() => setLoanCur(c)}>{c === 'PKR' ? t_("Rupay (PKR)") : c === 'USD' ? t_("Dollar (USD)") : c}</button>)}
              </div>
            </>
          )}
        </div>
      )}

      {!(isLoan(type) && old) && <AccountPick accounts={accounts} balances={balances} value={accountId} onChange={setAccountId} onCreate={onCreateAccount}
        label={type === 'transfer' ? t_("Kis account se?") : type === 'income' || type === 'got_back' || type === 'borrow' ? t_("Kis account mein aaye?") : type === 'adjust' ? t_("Kaunsa account?") : isLoan(type) ? t_("Kis account se diye?") : t_("Kis account se diye?")} />}

      {type === 'transfer' && (
        <AccountPick accounts={accounts} balances={balances} value={toAccountId} onChange={setTo} exclude={accountId} onCreate={onCreateAccount} label={t_("Kis account mein?")} />
      )}
      {crossCur && (
        <div className="fx-box">
          <label className="custom-one">
            <span>{t_("Kis rate par? 1")}{' '}{fx}{' '}{t_("= kitne")}{' '}{base}</span>
            <input inputMode="decimal" value={rate} placeholder={liveRate ? String(liveRate) : '0'} onChange={(e) => { const r = e.target.value.replace(/[^\d.]/g, ''); setRate(r); setToAmount(calcTo(amount, r)); }} />
            {liveRate ? <button type="button" className="rate-note fx-live" onClick={() => { setRate(String(liveRate)); setToAmount(calcTo(amount, liveRate)); }}>{t_("Binance ka abhi ka rate:")}{' '}{liveRate}{' '}{t_("(lagao)")}</button> : null}
          </label>
          <label className="custom-one">
            <span>{toAcc.name}{' '}{t_("mein kitne pohanche? (")}{toCur})</span>
            <input inputMode="decimal" value={toAmount} placeholder="0" onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, ''); setToAmount(t); setRate(calcRate(amount, t)); }} />
          </label>
          <small className="hint">{t_("Rate likho to raqam khud ban jayegi, ya pohanchi hui raqam likho to rate khud nikal aayega.")}</small>
        </div>
      )}

      {(type === 'expense' || type === 'income') && <CategoryGrid kind={type} value={category} onChange={setCategory} onCreate={onCreateCategory} />}
      {type === 'expense' && !initial && onSettle && <button type="button" className="settle-tip" onClick={onSettle}>{t_("Dost ka khata chuka rahe ho? Woh kharcha nahi,")}{' '}<b>{t_("yahan se bhejo")}</b>{' '}{t_("(warna kharcha do dafa ginega)")}</button>}

      <input className="text-field" placeholder={type === 'expense' ? t_("Kis cheez par? (agar chaho)") : t_("Note (agar chaho)")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      <DateRow date={date} setDate={setDate} time={time} setTime={setTime} />

      {amt > 0 && !problem && (
        <p className="preview live">
          {type === 'expense' && t_("{0} se {1} kharch", acc?.name, money(amt, cur))}
          {type === 'income' && t_("{0} mein {1} aaye", acc?.name, money(amt, cur))}
          {type === 'transfer' && t_("{0} se {1} mein {2}", acc?.name, toAcc?.name, money(crossCur ? Number(toAmount) : amt, toAcc?.currency))}
          {isLoan(type) && old && cur !== 'PKR' && amt > 0 && (rates[cur] ? t_("≈ {0} aaj ke rate par (1 {1} = {2}). ", money(amt * rates[cur]), cur, money(rates[cur])) : t_("{0} ka rate abhi nahi mila, net aate hi rupay mein dikhega. ", cur))}
          {isLoan(type) && old && t_("Purana: ")}
          {type === 'lend' && t_("{0} ne aap ko {1} wapas dene hain", who, money(amt, cur))}
          {type === 'got_back' && t_("{0} se {1} wapas mile", who, money(amt, cur))}
          {type === 'borrow' && t_("Aap ne {0} ko {1} wapas dene hain", who, money(amt, cur))}
          {type === 'paid_back' && t_("Aap ne {0} ko {1} wapas diye", who, money(amt, cur))}
          {type === 'adjust' && t_("{0} ka balance {1}: {2}", acc?.name, adjSign > 0 ? 'barhega' : 'ghatega', money(amt, cur))}
          {isLoan(type) && !old && acc && ` (${acc.name} ${type === 'lend' || type === 'paid_back' ? t_("se katenge") : t_("mein aayenge")})`}
        </p>
      )}

      {warnings.map((w) => <p key={w} className="b-msg warn form-warn">{w}</p>)}

      <div className="form-actions">
        {initial && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={!!problem}>{problem || (initial ? t_("Tabdeeli save karo") : t_("Save karo"))}</button>
      </div>
    </form>
  );
}
const who0 = (people, id) => people.find((c) => idOf(c) === id)?.name || t_("Un");

export { default as AccountForm } from './AccountForm';

export function ContactForm({ initial, onSave, onDelete }) {
  const [name, setName] = useState(initial?.name || '');
  const [phone, setPhone] = useState(initial?.phone || '');
  const submit = (e) => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), phone: phone.trim(), archived: false }); };
  return (
    <form className="form" onSubmit={submit}>
      {canPickContact() && (
        <button type="button" className="btn ghost wide pick-contact" onClick={async () => { try { const c = await pickContact(); if (c) { if (c.name) setName(c.name); if (c.phone) setPhone(c.phone); } } catch { /* band kar diya */ } }}>
          <ContactIcon size={18} />{' '}{t_("Phone ke contacts se chuno")}
        </button>
      )}
      <input className="text-field" placeholder={t_("Naam (jaise Ali bhai)")} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus={!canPickContact()} />
      <input className="text-field" placeholder={t_("Phone (agar chaho, WhatsApp yaad-dihani ke liye)")} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />
      <div className="form-actions">
        {initial && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={!name.trim()}>{initial ? t_("Tabdeeli save karo") : t_("Banda jodo")}</button>
      </div>
    </form>
  );
}

export function RatesForm({ prefs, accounts, live, extra = [], onSave }) {
  const used = useMemo(() => [...new Set([...accounts.filter((a) => !a.archived && a.currency !== 'PKR').map((a) => a.currency), ...extra.filter((c) => c !== 'PKR')])], [accounts, extra]);
  const [rates, setRates] = useState(() => ({ ...(prefs?.rates || {}) }));
  const [manual, setManual] = useState(() => [...(prefs?.manual || [])]);
  if (!used.length) return <p className="hint">{t_("Abhi sab accounts rupay (PKR) mein hain. Rate ki zaroorat nahi.")}</p>;
  const ago = (at) => { if (!at) return ''; const m = Math.round((Date.now() - at) / 60000); return m < 1 ? t_("abhi abhi") : m < 60 ? t_("{0} min pehle", m) : t_("{0} ghante pehle", Math.round(m / 60)); };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSave({ rates, manual }); }}>
      {used.map((c) => {
        const lv = live?.rates?.[c]; const isManual = manual.includes(c) || !lv;
        return (
          <div key={c} className="rate-box">
            <div className="seg two" role="radiogroup">
              <button type="button" className={'seg-opt plain' + (!manual.includes(c) ? ' on' : '')} onClick={() => setManual(manual.filter((x) => x !== c))}>{t_("Live rate")}</button>
              <button type="button" className={'seg-opt plain' + (manual.includes(c) ? ' on' : '')} onClick={() => setManual([...new Set([...manual, c])])}>{t_("Khud likhunga")}</button>
            </div>
            {!manual.includes(c) && (lv ? (
              <>
                <p className="rate-big"><i className="live-dot" /> 1 {c}{' '}{t_("= Rs")}{' '}{lv.toLocaleString('en-PK', { maximumFractionDigits: 2 })}</p>
                <p className="rate-src">{live.sources?.[c] === 'Binance P2P' ? t_("Binance P2P par bechne (sell) ka rate") : live.sources?.[c]}, {ago(live.at)}{t_(". Har kuch minute baad khud badalta hai.")}</p>
              </>
            ) : <p className="rate-src">{t_("Live rate abhi nahi mila (net check karo). Tab tak neeche likha rate chalega.")}</p>)}
            {isManual && (
              <label className="custom-one">
                <span>1 {c}{' '}{t_("= kitne rupay?")}</span>
                <input inputMode="decimal" value={rates[c] ?? ''} placeholder={c === 'USDT' ? t_("jaise 282") : '0'} onChange={(e) => setRates({ ...rates, [c]: e.target.value.replace(/[^\d.]/g, '') })} />
              </label>
            )}
          </div>
        );
      })}
      <button className="btn primary"><Check size={17} />{' '}{t_("Save karo")}</button>
    </form>
  );
}
