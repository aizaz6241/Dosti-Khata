import { t_ } from '../i18n.js';
import AccountLink from '../mine/AccountLink';
import { idOf } from '../../server/money.js';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Calculator from './Calculator';
import { Trash2, ImagePlus, X, Sparkles, Calculator as CalcIcon, Minus, Plus as PlusIcon, HandCoins } from 'lucide-react';
import { CATEGORIES, compressImage, shotUrl, useShotSrc, rs, num, today, nowTime } from '../lib';

export function AmountInput({ value, onChange, autoFocus, label, calc = true, parts, cur = t_("Rs") }) {
  const [showCalc, setShowCalc] = useState(false);
  const [calcInit, setCalcInit] = useState('');
  const sum = parts?.length > 1 ? Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100 : null;
  const showParts = sum != null && Number(value) === sum;
  const len = String(value || '0').length;
  const size = len > 9 ? 30 : len > 7 ? 36 : 46; // lambi raqam: font khud chhota
  return (
    <div className="amount-wrap">
      <label className="amount-field">
        {label && <span className="amount-label">{label}</span>}
        <span className="amount-row" style={{ '--amt': size + 'px' }}>
          <span className="amount-cur">{cur}</span>
          {/* Chaurai chhupe hue text se, input us ke upar: kisi phone par nahi katega */}
          <span className="amount-box">
            <span className="amount-sizer" aria-hidden="true">{value || '0'}</span>
            <input
              inputMode="decimal"
              placeholder="0"
              value={value}
              autoFocus={autoFocus}
              onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'))}
              aria-label={label || t_("Raqam")}
            />
          </span>
        </span>
      </label>
      {showParts && !showCalc && (
        <button type="button" className="parts-line" onClick={() => { setCalcInit(parts.join('+')); setShowCalc(true); }}>
          {parts.map((p) => num(p)).join(' + ')} = <b>{num(sum)}</b> <span>{t_("Calculator mein dekho")}</span>
        </button>
      )}
      {calc && (
        <button type="button" className={'calc-toggle' + (showCalc ? ' on' : '')} onClick={() => { if (!showCalc) setCalcInit(showParts ? parts.join('+') : ''); setShowCalc((v) => !v); }} aria-expanded={showCalc}>
          <CalcIcon size={17} /> {showCalc ? t_("Calculator band karo") : t_("Calculator")}
        </button>
      )}
      <AnimatePresence initial={false}>
        {showCalc && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <Calculator key={calcInit} initial={calcInit} onUse={(r) => { onChange(String(r)); setShowCalc(false); }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Segmented({ options, value, onChange, name }) {
  return (
    <div className="seg" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={'seg-opt' + (value === o.value ? ' on' : '')}
          style={o.color ? { '--c': o.color } : undefined}
          onClick={() => onChange(o.value)}
        >
          {value === o.value && <motion.span layoutId={'seg-' + name} className="seg-bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="seg-label">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function DeleteButton({ onDelete }) {
  const [sure, setSure] = useState(false);
  return (
    <button type="button" className={'btn danger' + (sure ? ' sure' : '')} onClick={() => (sure ? onDelete() : setSure(true))}>
      <Trash2 size={17} /> {sure ? t_("Pakka? Dobara dabao") : t_("Delete")}
    </button>
  );
}

export function DateRow({ date, setDate, time, setTime }) {
  return (
    <div className="field">
      <span className="field-label">{t_("Tareekh aur time")}</span>
      <div className="when-row">
        <input type="date" className="date-field" value={date} max={today()} onChange={(e) => setDate(e.target.value)} aria-label={t_("Tareekh")} />
        <input type="time" className="date-field" value={time} onChange={(e) => setTime(e.target.value)} aria-label={t_("Time")} />
      </div>
    </div>
  );
}

/* ---------------- AI ne bhara: banner ---------------- */
const AI_LABEL = { payer: t_("Kis ne diye"), amount: t_("Raqam"), forWhom: t_("Kis ka hissa"), category: 'Qisam', date: t_("Tareekh") };
function AiBanner({ ai }) {
  if (!ai) return null;
  const check = [...new Set([...(ai.missing || []), ...(ai.assumed || [])])];
  return (
    <div className="ai-banner">
      <p className="ai-head"><Sparkles size={15} />{' '}{t_("AI ne bhara hai. Dekh kar khud Save karo.")}</p>
      <p className="ai-said">{t_("Aap ne kaha:")}{' '}<q>{ai.transcript}</q></p>
      {ai.question && <p className="ai-q">{ai.question}</p>}
      {check.length > 0 && <p className="ai-check-list">{t_("Peele khane zaroor dekho:")}{' '}{check.map((c) => AI_LABEL[c]).filter(Boolean).join(', ')}</p>}
    </div>
  );
}
const flag = (ai, ...f) => (ai && f.some((x) => ai.missing?.includes(x) || ai.assumed?.includes(x)) ? ' ai-check' : '');

/* ---------------- Kharcha ---------------- */
export function ExpenseForm({ me, otherId, names, colors, initial, prefill, ai, onSave, onDelete, busy, saveLabel, accounts, linkInit = '' }) {
  const [link, setLink] = useState(linkInit);
  const seed = initial || prefill;
  const initSplit = seed ? (['half', 'full', 'self', 'custom'].includes(seed.split) ? seed.split : 'custom') : 'half';
  // Naya kharcha: "kis ne diye" khud se chuna hua nahi (pehle "main ne" hota tha aur ghalti se reh jata tha)
  const [paidBy, setPaidBy] = useState(initial ? initial.paidBy : prefill ? prefill.paidBy : '');
  const [amount, setAmount] = useState(seed?.amount ? String(seed.amount) : '');
  const [note, setNote] = useState(seed?.note || '');
  const [category, setCategory] = useState(seed?.category || 'sauda');
  const [split, setSplit] = useState(initSplit);
  const [custom, setCustom] = useState(seed && initSplit === 'custom' ? String(seed.calc?.owed ?? seed.owed ?? '') : '');
  const [date, setDate] = useState(seed?.date || today());
  const [time, setTime] = useState(seed?.time || nowTime());
  const [people, setPeople] = useState(seed?.people || 0);
  // N bandon mein barabar: doosre ka hissa = kul / N
  const splitAmong = (n) => { setPeople(n); const a = Number(amount) || 0; if (a > 0) setCustom(String(Math.round((a / n) * 100) / 100)); };
  useEffect(() => { if (people > 0) { const a = Number(amount) || 0; setCustom(a > 0 ? String(Math.round((a / people) * 100) / 100) : ''); } }, [amount]); // eslint-disable-line

  const other = names[otherId];
  const debtor = paidBy === me ? otherId : me;
  const amt = Number(amount) || 0;
  const owed = split === 'half' ? amt / 2 : split === 'full' ? amt : split === 'self' ? 0 : Math.min(Number(custom) || 0, amt);
  const debtorName = debtor === me ? t_("mera") : t_("{0} ka", other);
  const payerName = paidBy === me ? t_("mera") : t_("{0} ka", other);

  let preview = !paidBy ? t_("Pehle chuno kis ne paise diye.") : t_("Raqam likho, hisaab yahan dikhega.");
  if (!paidBy) { /* upar wala hi */ } else if (amt > 0 && split === 'self') {
    preview = t_("Ye poora {0} apna kharcha hai, hisaab mein kuch nahi badlega.", payerName);
  } else if (amt > 0 && owed > 0) {
    preview = debtor === me ? t_("Aap ne {0} ko {1} dene hain", other, rs(owed)) : t_("{0} ne aap ko {1} dene hain", other, rs(owed));
  } else if (amt > 0) preview = t_("Hissa likho.");

  const submit = (ev) => {
    ev.preventDefault();
    if (!paidBy || amt <= 0 || (owed <= 0 && split !== 'self')) return;
    onSave({ type: 'expense', amount: amt, note, category, paidBy, split, owed, date, time, people: split === 'custom' ? people || undefined : undefined, parts: prefill?.parts && Number(amount) === prefill.parts.reduce((a, b) => a + b, 0) ? prefill.parts : undefined, ...(accounts?.length ? { _link: paidBy === me ? link : '' } : {}) });
  };

  return (
    <form className="form" onSubmit={submit}>
      <AiBanner ai={ai} />
      <div className={'field payer-pick' + (paidBy ? '' : ' need') + flag(ai, 'payer')}>
        <span className="field-label">{t_("Kis ne paise diye?")}{' '}{!paidBy && <em>{t_("Pehle yeh chuno")}</em>}</span>
        <Segmented name="paidBy" value={paidBy} onChange={(v) => { setPaidBy(v); if (split === 'self') setSplit('half'); }}
          options={[{ value: me, label: t_("Main ne"), color: colors[me] }, { value: otherId, label: t_("{0} ne", other), color: colors[otherId] }]} />
      </div>

      <div className={flag(ai, 'amount').trim()}><AmountInput label={t_("Kul kitne diye?")} value={amount} onChange={setAmount} autoFocus={!initial && !prefill} parts={prefill?.parts} /></div>
      <input className="text-field" placeholder={t_("Kis cheez par? (sabzi, chai, program, kuch bhi)")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />

      <div className={'chips' + flag(ai, 'category')} role="radiogroup" aria-label={t_("Qisam")}>
        {CATEGORIES.map((c) => {
          const Icon = c.icon;
          return (
            <button type="button" key={c.id} role="radio" aria-checked={category === c.id} className={'chip' + (category === c.id ? ' on' : '')} onClick={() => setCategory(c.id)}>
              <Icon size={15} /> {c.label}
            </button>
          );
        })}
      </div>

      <div className={'field' + flag(ai, 'forWhom')}>
        <span className="field-label">{t_("Ye kharcha kis ka tha?")}</span>
        <div className="split-grid">
          {[
            { v: 'half', t: t_("Dono ka, aadha-aadha"), s: amt ? t_("{0} har ek", rs(amt / 2)) : t_("Barabar baant") },
            { v: 'full', t: t_("Sirf {0}", debtorName), s: amt ? t_("Poore {0}", rs(amt)) : t_("Poori raqam") },
            // "Sirf dene wale ka" dost ke khate mein nahi chahiye (woh apna kharcha hai, Mera Hisaab mein likho). Purani entry ho to dikhao.
            initial?.split === 'self' && { v: 'self', t: t_("Sirf {0}", payerName), s: t_("Hisaab par asar nahi") },
            { v: 'custom', t: t_("Apni marzi"), s: (debtor === me ? t_("Mera hissa likho") : t_("{0} ka hissa likho", other)) },
          ].filter(Boolean).map((o) => (
            <button type="button" key={o.v} className={'split-opt' + (split === o.v ? ' on' : '')} onClick={() => setSplit(o.v)} aria-pressed={split === o.v}>
              <strong>{o.t}</strong>
              <small>{o.s}</small>
            </button>
          ))}
        </div>
        {split === 'custom' && (
          <div className="custom-box">
            <label className="custom-one">
              <span>{debtor === me ? t_("Mera hissa") : t_("{0} ka hissa", other)}</span>
              <input inputMode="decimal" value={custom} placeholder="0" autoFocus={!prefill} onChange={(e) => { setPeople(0); setCustom(e.target.value.replace(/[^\d.]/g, '')); }} />
            </label>
            <div className="people-split">
              <span>{t_("Ya kitne bandon mein barabar?")}</span>
              <div className="stepper">
                <button type="button" onClick={() => splitAmong(Math.max(2, (people || 2) - 1))} aria-label={t_("Kam")}><Minus size={16} /></button>
                <b>{people || '?'}</b>
                <button type="button" onClick={() => splitAmong(Math.min(30, (people || 1) + 1))} aria-label={t_("Zyada")}><PlusIcon size={16} /></button>
              </div>
            </div>
            {people > 0 && amt > 0 && <p className="people-note">{rs(amt)} ÷ {people}{' '}{t_("bande =")}{' '}{rs(amt / people)}{' '}{t_("har ek ka")}</p>}
          </div>
        )}
      </div>

      <AccountLink accounts={accounts} value={link} onChange={setLink} dir={paidBy === me ? 'out' : null} />

      <div className={flag(ai, 'date').trim()}><DateRow date={date} setDate={setDate} time={time} setTime={setTime} /></div>

      <div className={'preview' + (amt > 0 && (owed > 0 || split === 'self') ? ' live' : '')}>
        <p>{preview}</p>
        {amt > 0 && owed > 0 && owed < amt && <small>{t_("Khata mein sirf")}{' '}{rs(owed)}{' '}{t_("likha jayega, poora bill nahi.")}</small>}
        {amt > 0 && split === 'self' && <small>{t_("Ye sirf aap ko dikhega,")}{' '}{other}{' '}{t_("ko nahi.")}</small>}
      </div>

      <div className="form-actions">
        {initial && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={busy || !paidBy || amt <= 0 || (owed <= 0 && split !== 'self')}>{saveLabel || (initial ? t_("Tabdeeli save karo") : t_("Kharcha save karo"))}</button>
      </div>
    </form>
  );
}

/* ---------------- Payment ---------------- */
// receive: "Dost se paise liye" (haath mein ya account mein). Qarz hi hai (dost -> mujhe), lekin
// pehla sawal yeh ke paise mere kis account mein aaye, taake Mera Hisaab mein bhi dikhein.
export function PaymentForm({ me, otherId, names, colors, balance, initial, prefill, ai, prefillClear, onSave, onDelete, busy, loan: loanProp, receive, saveLabel, accounts, linkInit = '' }) {
  // Badalte waqt qisam bhi badal sakte ho (payment <-> qarz), warna jo thi wohi rehti hai
  const [kind, setKind] = useState(loanProp || receive ? 'loan' : 'payment');
  const loan = kind === 'loan';
  const [link, setLink] = useState(linkInit);
  const other = names[otherId];
  const defaultFrom = initial?.from || (receive || loan ? otherId : balance.amount > 0 ? balance.from : me);
  const [from, setFrom] = useState(prefill ? prefill.from : defaultFrom);
  const [amount, setAmount] = useState(initial ? String(initial.amount) : prefill ? (prefill.amount ? String(prefill.amount) : '') : prefillClear && balance.amount > 0 ? String(Math.round(balance.amount)) : '');
  const [note, setNote] = useState(initial?.note || prefill?.note || '');
  const [date, setDate] = useState(initial?.date || prefill?.date || today());
  const [time, setTime] = useState(initial?.time || prefill?.time || nowTime());
  const [shot, setShot] = useState(null); // naya screenshot (dataUrl)
  const [keepOld, setKeepOld] = useState(!!(initial && shotUrl(initial)));
  const [shotErr, setShotErr] = useState('');
  const fileInput = useRef();
  const to = from === me ? otherId : me;
  const amt = Number(amount) || 0;

  const owedNow = balance.amount > 0 && balance.from === from ? balance.amount : 0;
  const creditNow = balance.amount > 0 && balance.from === to ? balance.amount : 0;
  let after = '';
  if (!initial && amt > 0) {
    const net = owedNow - creditNow - amt;
    const fromName = from === me ? t_("Aap") : other;
    const toName = to === me ? 'aap' : other;
    const toCap = to === me ? t_("Aap") : other;
    const fromLow = from === me ? 'aap' : other;
    if (loan) {
      const n = creditNow + amt - owedNow; // ab "to" ne kitna dena hai
      after = n > 0.5 ? t_("Is ke baad {0} ne {1} ko {2} dene honge.", toCap, fromLow === 'aap' ? 'aap' : other, rs(n)) : t_("Is ke baad hisaab barabar ho jayega.");
    } else if (Math.abs(net) < 0.5) after = t_("Is ke baad hisaab bilkul barabar ho jayega.");
    else if (net > 0) after = t_("Is ke baad bhi {0} ne {1} aur dene honge.", fromName, rs(net));
    else after = t_("Is ke baad {0} {1} ke paas advance rahenge.", rs(-net), toName);
  }

  const pick = async (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    setShotErr('');
    try { setShot(await compressImage(f)); } catch (e) { setShotErr(e.message); }
  };

  const submit = (ev) => {
    ev.preventDefault();
    if (amt <= 0 || !from) return;
    const body = { type: kind, amount: amt, from, note, date, time };
    if (accounts?.length) body._link = link;
    if (shot) body.screenshot = shot;
    else if (initial && shotUrl(initial) && !keepOld) body.removeScreenshot = true;
    onSave(body);
  };

  const oldShot = useShotSrc(initial ? shotUrl(initial) : null);
  const preview = shot || (keepOld ? oldShot : null);

  return (
    <form className="form" onSubmit={submit}>
      <AiBanner ai={ai} />
      {initial && !receive && (
        <div className="field">
          <span className="field-label">{t_("Yeh kya tha?")}</span>
          <Segmented name="kind" value={kind} onChange={setKind}
            options={[{ value: 'payment', label: t_("Hisaab chukaya"), color: '#0F3D33' }, { value: 'loan', label: t_("Qarz / udhaar"), color: '#6B3FB0' }]} />
          <p className="flow-line">{loan ? t_("Qarz: jis ko mile us ne wapas dena hai. Kharcha nahi.") : t_("Payment: purana hisaab chukaya (kharche ya qarz ke badle).")}</p>
        </div>
      )}
      {receive ? (
        <p className="recv-line"><HandCoins size={17} />{' '}{t_("{0} ne aap ko paise diye. Yeh aap ke account mein bhi aayenge, aur khate mein likha jayega ke aap ne {1} ko wapas dene hain.", other, other)}</p>
      ) : (
      <div className={'field' + flag(ai, 'payer')}>
        <span className="field-label">{loan ? t_("Kis ne qarz diya?") : t_("Kis ne paise bheje?")}</span>
        <Segmented name="from" value={from} onChange={setFrom}
          options={[{ value: me, label: t_("Main ne"), color: colors[me] }, { value: otherId, label: t_("{0} ne", other), color: colors[otherId] }]} />
        <p className="flow-line">{!from ? t_("Chuno kis ne diye") : loan
          ? (from === me ? t_("Aap ne {0} ko qarz diya, ab {1} ne wapas dena hai", other, other) : t_("{0} ne aap ko qarz diya, ab aap ne wapas dena hai", other))
          : (from === me ? t_("Aap ne {0} ko bheje", other) : t_("{0} ne aap ko bheje", other))}</p>
      </div>
      )}

      <div className={flag(ai, 'amount').trim()}><AmountInput label={receive ? t_("Kitne diye?") : undefined} value={amount} onChange={setAmount} autoFocus={!initial && !prefill} parts={prefill?.parts} /></div>

      {receive && <AccountLink accounts={accounts} value={link} onChange={setLink} dir="in" />}
      {receive && !accounts?.length && <p className="hint">{t_("Mera Hisaab mein koi account (Cash, Bank) bana lo, phir yeh paise us mein bhi dikhenge.")}</p>}

      {!initial && !prefill && !loan && owedNow > 0 && (
        <button type="button" className="quick-clear" onClick={() => setAmount(String(Math.round(owedNow)))}>
          {t_("Poora hisaab clear:")}{' '}<b>{rs(owedNow)}</b>
        </button>
      )}

      <input className="text-field" placeholder={receive ? t_("Kis liye? (jaise attestation, trip ka kharcha)") : loan ? t_("Kis liye? (jaise fees, ghar bhejne ke liye)") : t_("Note (jaise JazzCash, Easypaisa, cash)")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />

      <div className="field">
        <span className="field-label">{t_("Screenshot (agar chaho)")}</span>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={pick} />
        {preview ? (
          <div className="shot-pick">
            <img src={preview} alt={t_("Payment ka screenshot")} />
            <div>
              <button type="button" className="btn ghost small-g" onClick={() => fileInput.current.click()}>{t_("Badlo")}</button>
              <button type="button" className="btn danger small-g" onClick={() => { setShot(null); setKeepOld(false); }}><X size={15} />{' '}{t_("Hatao")}</button>
            </div>
          </div>
        ) : (
          <button type="button" className="shot-add" onClick={() => fileInput.current.click()}>
            <ImagePlus size={20} />
            <span><strong>{t_("Screenshot lagao")}</strong><small>{t_("Dono ke record mein saboot rahega")}</small></span>
          </button>
        )}
        {shotErr && <p className="err">{shotErr}</p>}
      </div>

      {!receive && <AccountLink accounts={accounts} value={link} onChange={setLink} dir={from ? (from === me ? 'out' : 'in') : null} />}

      <DateRow date={date} setDate={setDate} time={time} setTime={setTime} />

      {after && <p className="preview live">{after}</p>}
      {receive && amt > 0 && <p className="hint">{link ? t_("{0} aap ke {1} mein jud jayenge. Is se jo kharcha karo, Mera Hisaab mein usi account se apni asal qisam (attestation, khana...) mein likho.", rs(amt), accounts?.find((a) => idOf(a) === link)?.name || t_("account")) : t_("Koi account nahi chuna: paise sirf khate mein likhe jayenge, aap ke account mein nahi.")}</p>}
      {!loan && <p className="hint">{t_("Purane kharche, sab se purana pehle, khud tick ho jayenge.")}</p>}

      <div className="form-actions">
        {initial && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={busy || amt <= 0 || !from}>{busy ? t_("Save ho raha hai...") : saveLabel || (initial ? t_("Tabdeeli save karo") : receive ? t_("Save karo") : loan ? t_("Qarz save karo") : t_("Payment save karo"))}</button>
      </div>
    </form>
  );
}

/* ---------------- PIN badlo ---------------- */
export function PinForm({ onSave, busy }) {
  const [oldPin, setOld] = useState('');
  const [newPin, setNew] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const digits = (v) => v.replace(/\D/g, '').slice(0, 8);
  const submit = async (ev) => {
    ev.preventDefault();
    setErr('');
    if (newPin.length < 6) return setErr(t_("Naya PIN 6 se 8 hindson ka ho."));
    if (/^(\d)\1+$/.test(newPin) || '0123456789'.includes(newPin) || '9876543210'.includes(newPin)) return setErr(t_("Itna aasaan PIN nahi (1111, 1234). Koi aur rakho."));
    if (newPin !== again) return setErr(t_("Naya PIN dono dafa ek jaisa likho."));
    try { await onSave(oldPin, newPin); } catch (e) { setErr(e.message); }
  };
  return (
    <form className="form" onSubmit={submit}>
      <label className="pin-field"><span>{t_("Purana PIN")}</span><input type="password" inputMode="numeric" autoComplete="current-password" value={oldPin} onChange={(e) => setOld(digits(e.target.value))} /></label>
      <label className="pin-field"><span>{t_("Naya PIN")}</span><input type="password" inputMode="numeric" autoComplete="new-password" value={newPin} onChange={(e) => setNew(digits(e.target.value))} /></label>
      <label className="pin-field"><span>{t_("Naya PIN dobara")}</span><input type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={(e) => setAgain(digits(e.target.value))} /></label>
      {err && <p className="err">{err}</p>}
      <p className="hint">{t_("PIN badalne ke baad doosre phones par aap ka account khud log out ho jayega.")}</p>
      <button className="btn primary" disabled={busy || !oldPin || !newPin}>{t_("PIN badlo")}</button>
    </form>
  );
}
