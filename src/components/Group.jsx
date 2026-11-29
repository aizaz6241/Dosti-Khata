// Group khata: har do logon ka alag hisaab (jis ka karz hai usi ko dena)
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, ArrowUpRight, Users, Crown, UserPlus, Link2, QrCode, Pencil, LogOut, X, Check, UserRound, Send, Receipt, CircleCheck, Clock } from 'lucide-react';
import { groupLedger, myGroupView } from '../../server/ledger.js';
import { CATEGORIES, catOf, rs, today, nowTime, dayLabel } from '../lib';
import { AmountInput, Segmented, DeleteButton, DateRow } from './Forms';
import { colorOf } from './KhataList';

const round = (n) => Math.round(Number(n) * 100) / 100;
export const personOf = (k, id) => k.people.find((p) => p.id === id) || { id, name: 'Purana member' };
const nm = (k, id, me) => (id === me ? 'Aap' : personOf(k, id).name);

export function groupNumbers(k, rows, me) {
  const gl = groupLedger(rows, k.members);
  return { gl, ...myGroupView(gl, me) };
}

/* ---------- Group ki screen ---------- */
export function GroupView({ k, rows, me, onExpense, onPayment, onOpen, onConfirm, newKeys }) {
  const { gl, lene, dene, withMe } = useMemo(() => groupNumbers(k, rows, me), [k, rows, me]);
  const net = round(lene - dene);
  const others = gl.pairs.filter((b) => b.from !== me && b.to !== me);
  const list = useMemo(() => [...rows].sort((a, b) => `${b.date} ${b.time || ''} ${b.createdAt || ''}`.localeCompare(`${a.date} ${a.time || ''} ${a.createdAt || ''}`)), [rows]);
  const toConfirm = rows.filter((e) => e.type === 'payment' && e.to === me && !e.confirmedAt);

  return (
    <div className="screen">
      <section className="hero g-hero">
        <p className="g-count"><Users size={14} /> {k.members.length} log</p>
        <p className="hero-line">{net > 0 ? 'Aap ko kul lene hain' : net < 0 ? 'Aap ne kul dene hain' : 'Aap ka hisaab barabar hai'}</p>
        <p className={'hero-amt' + (net > 0 ? ' in' : net < 0 ? ' out' : '')}>{rs(Math.abs(net))}</p>
        {lene > 0 && dene > 0 && <p className="g-split">{rs(lene)} lene · {rs(dene)} dene</p>}
        <div className="hero-actions">
          <motion.button whileTap={{ scale: 0.96 }} className="btn light" onClick={() => onExpense()}><Plus size={18} /> Kharcha likho</motion.button>
          <motion.button whileTap={{ scale: 0.96 }} className="btn outline-light" onClick={() => onPayment()}><ArrowUpRight size={18} /> Paise diye</motion.button>
        </div>
      </section>

      {toConfirm.map((e) => (
        <motion.div key={e._id} className="confirm-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div><strong>{nm(k, e.from, me)} ne {rs(e.amount)} diye</strong><span>{e.note ? `${e.note}, ` : ''}{dayLabel(e.date)}. Mil gaye?</span></div>
          <button className="btn small ok" onClick={() => onConfirm(e)}>Haan, mil gaye</button>
          <button className="btn small ghost-s" onClick={() => onOpen(e)}>Dekho</button>
        </motion.div>
      ))}

      <p className="kl-label">Aap ka hisaab</p>
      {withMe.length === 0 ? (
        <div className="g-even"><CircleCheck size={18} /> Kisi ke saath kuch baqi nahi</div>
      ) : (
        <div className="entries">
          {withMe.map((b) => {
            const them = b.to === me ? b.from : b.to;
            const p = personOf(k, them);
            const iOwe = b.from === me;
            return (
              <div key={them} className="entry">
                <span className="who-av sm" style={{ '--c': colorOf(them) }}>{p.name[0]}</span>
                <span className="entry-main">
                  <span className="entry-title">{p.name}{p.ghost ? <small className="g-ghost"> · app par nahi</small> : null}</span>
                  <span className={'entry-sub ' + (iOwe ? 'neg' : 'pos')}>{iOwe ? 'Aap ne dene hain' : 'Aap ko dene hain'} · {rs(b.amount)}</span>
                </span>
                {iOwe
                  ? <button className="btn small" onClick={() => onPayment({ from: me, to: them, amount: b.amount })}>Clear karo</button>
                  : <button className="btn small ghost-s" onClick={() => onPayment({ from: them, to: me, amount: b.amount })}>Mil gaye</button>}
              </div>
            );
          })}
        </div>
      )}

      {others.length > 0 && (
        <>
          <p className="kl-label">Baqi logon ka hisaab</p>
          <div className="entries g-others">
            {others.map((b) => (
              <div key={b.from + b.to} className="entry small">
                <span className="entry-main"><span className="entry-sub"><b>{personOf(k, b.from).name}</b> ne <b>{personOf(k, b.to).name}</b> ko dene hain</span></span>
                <span className="g-amt">{rs(b.amount)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="kl-label">Entries</p>
      {list.length === 0 ? (
        <div className="empty"><p>Abhi koi kharcha nahi. Pehla kharcha likho, sab ka hissa khud ban jayega.</p></div>
      ) : (
        <div className="entries">
          {list.map((e) => <GroupRow key={e.clientId || e._id} e={e} k={k} me={me} onOpen={onOpen} isNew={newKeys?.has(String(e.clientId || e._id))} />)}
        </div>
      )}
    </div>
  );
}

function GroupRow({ e, k, me, onOpen, isNew }) {
  const exp = e.type === 'expense';
  const c = exp ? catOf(e.category) : null;
  const Icon = exp ? c.icon : Send;
  const mine = exp ? Number(e.shares?.[me] || 0) : 0;
  const n = exp ? Object.keys(e.shares || {}).length : 0;
  return (
    <button className={'entry' + (isNew ? ' is-new' : '')} onClick={() => onOpen(e)}>
      <span className="entry-icon" style={{ '--c': exp ? c.color || '#17584A' : '#3442B8' }}><Icon size={19} /></span>
      <span className="entry-main">
        <span className="entry-title">{exp ? e.note || c.label : `${nm(k, e.from, me)} ne ${nm(k, e.to, me).replace('Aap', 'aap')} ko diye`}</span>
        <span className="entry-sub">
          {dayLabel(e.date)} · {exp ? `${nm(k, e.paidBy, me)} ne diye · ${n} mein` : e.confirmedAt ? 'Tasdeeq ho gayi ✓' : 'Tasdeeq baqi'}
          {e.pending ? ' · sync baqi' : ''}
        </span>
      </span>
      <span className="g-row-amt">
        <b>{rs(e.amount)}</b>
        {exp && mine > 0 && <small>aap ka {rs(mine)}</small>}
      </span>
    </button>
  );
}

/* ---------- Kharcha form ---------- */
export function GroupExpenseForm({ k, me, initial, onSave, onDelete, busy }) {
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [note, setNote] = useState(initial?.note || '');
  const [category, setCategory] = useState(initial?.category || 'khana');
  const [paidBy, setPaidBy] = useState(initial?.paidBy || me);
  const [mode, setMode] = useState(initial?.split === 'custom' ? 'custom' : 'equal');
  const [among, setAmong] = useState(() => (initial ? Object.keys(initial.shares || {}) : [...k.members]));
  const [custom, setCustom] = useState(() => Object.fromEntries(Object.entries(initial?.shares || {}).map(([id, v]) => [id, String(v)])));
  const [date, setDate] = useState(initial?.date || today());
  const [time, setTime] = useState(initial?.time || nowTime());
  const [err, setErr] = useState('');
  const amt = round(amount);
  const toggle = (id) => setAmong((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  const shares = useMemo(() => {
    if (mode === 'custom') return Object.fromEntries(Object.entries(custom).map(([id, v]) => [id, round(v)]).filter(([, v]) => v > 0));
    const ids = k.members.filter((m) => among.includes(m));
    if (!ids.length || !(amt > 0)) return {};
    const each = Math.floor((amt / ids.length) * 100) / 100;
    const out = Object.fromEntries(ids.map((id) => [id, each]));
    let left = round(amt - each * ids.length);
    for (const id of ids) { if (left <= 0) break; out[id] = round(out[id] + 0.01); left = round(left - 0.01); }
    return out;
  }, [mode, custom, among, amt, k.members]);
  const sum = round(Object.values(shares).reduce((a, b) => a + b, 0));
  const left = round(amt - sum);

  const submit = (ev) => {
    ev.preventDefault(); setErr('');
    if (!(amt > 0)) return setErr('Raqam likho.');
    if (!Object.keys(shares).length) return setErr('Kin mein baantna hai? chuno.');
    if (Math.abs(left) > 0.05) return setErr(left > 0 ? `Abhi ${rs(left)} kisi ke hisse mein nahi.` : `Hisse kul raqam se ${rs(-left)} zyada hain.`);
    onSave({ groupMode: true, type: 'expense', amount: amt, note: note.trim(), category, paidBy, split: mode, shares, date, time });
  };
  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <span className="field-label">Kis ne paise diye?</span>
        <div className="chips wrap">
          {k.people.filter((p) => k.admin === me || p.id === me || p.id === initial?.paidBy).map((p) => (
            <button type="button" key={p.id} className={'chip' + (paidBy === p.id ? ' on' : '')} onClick={() => setPaidBy(p.id)}>{p.id === me ? 'Main ne' : p.name}</button>
          ))}
        </div>
        {k.admin !== me && <p className="hint">Kisi aur ka diya hua kharcha admin likhe (ya woh khud).</p>}
      </div>
      <AmountInput label="Kul kitne diye?" value={amount} onChange={setAmount} autoFocus={!initial} />
      <input className="text-field" placeholder="Kis cheez par? (khana, hotel, petrol...)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      <div className="chips" role="radiogroup" aria-label="Qisam">
        {CATEGORIES.map((c) => { const I = c.icon; return <button type="button" key={c.id} className={'chip' + (category === c.id ? ' on' : '')} onClick={() => setCategory(c.id)}><I size={15} /> {c.label}</button>; })}
      </div>
      <div className="field">
        <span className="field-label">Kin mein baantna hai?</span>
        <Segmented name="gsplit" value={mode} onChange={setMode} options={[{ value: 'equal', label: 'Barabar', color: '#0F3D33' }, { value: 'custom', label: 'Apni marzi', color: '#0F3D33' }]} />
        {mode === 'equal' ? (
          <div className="g-pick">
            {k.people.map((p) => {
              const on = among.includes(p.id);
              return (
                <button type="button" key={p.id} className={'g-person' + (on ? ' on' : '')} onClick={() => toggle(p.id)}>
                  <span className="who-av sm" style={{ '--c': colorOf(p.id) }}>{on ? <Check size={16} /> : p.name[0]}</span>
                  <span>{p.id === me ? 'Main' : p.name}</span>
                  <small>{on && shares[p.id] ? rs(shares[p.id]) : ''}</small>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="g-custom">
            {k.people.map((p) => (
              <label key={p.id} className="g-cust-row">
                <span className="who-av sm" style={{ '--c': colorOf(p.id) }}>{p.name[0]}</span>
                <span className="g-cust-name">{p.id === me ? 'Main' : p.name}</span>
                <input inputMode="decimal" placeholder="0" value={custom[p.id] || ''} onChange={(e) => setCustom((c) => ({ ...c, [p.id]: e.target.value.replace(/[^\d.]/g, '') }))} />
              </label>
            ))}
            {amt > 0 && <p className={'hint' + (Math.abs(left) > 0.05 ? ' warn-text' : '')}>{Math.abs(left) <= 0.05 ? 'Sab hisse poore ✓' : left > 0 ? `Abhi ${rs(left)} baqi` : `${rs(-left)} zyada`}</p>}
          </div>
        )}
      </div>
      <DateRow date={date} setDate={setDate} time={time} setTime={setTime} />
      {err && <p className="err">{err}</p>}
      <div className="form-actions">
        {initial && onDelete && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={busy || !(amt > 0)}>{initial ? 'Tabdeeli save karo' : 'Kharcha save karo'}</button>
      </div>
    </form>
  );
}

/* ---------- Paise diye (kisi ek ko) ---------- */
export function GroupPaymentForm({ k, me, initial, prefill, onSave, onDelete, busy }) {
  const start = initial || prefill || {};
  const [from, setFrom] = useState(start.from || me);
  const [to, setTo] = useState(start.to || '');
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [note, setNote] = useState(initial?.note || '');
  const [date, setDate] = useState(initial?.date || today());
  const [time, setTime] = useState(initial?.time || nowTime());
  const [err, setErr] = useState('');
  const amt = round(amount);
  const submit = (ev) => {
    ev.preventDefault(); setErr('');
    if (!to || to === from) return setErr('Kis ko diye? chuno.');
    if (!(amt > 0)) return setErr('Raqam likho.');
    onSave({ groupMode: true, type: 'payment', from, to, amount: amt, note: note.trim(), date, time });
  };
  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <span className="field-label">Kis ne diye?</span>
        <div className="chips wrap">{k.people.map((p) => <button type="button" key={p.id} className={'chip' + (from === p.id ? ' on' : '')} onClick={() => { setFrom(p.id); if (k.admin !== me && p.id !== me) setTo(me); else if (to === p.id) setTo(''); }}>{p.id === me ? 'Main ne' : p.name}</button>)}</div>
      </div>
      <div className="field">
        <span className="field-label">Kis ko diye?</span>
        <div className="chips wrap">{k.people.filter((p) => p.id !== from && (k.admin === me || from === me || p.id === me)).map((p) => <button type="button" key={p.id} className={'chip' + (to === p.id ? ' on' : '')} onClick={() => setTo(p.id)}>{p.id === me ? 'Mujhe' : p.name}</button>)}</div>
      </div>
      <AmountInput label="Kitne diye?" value={amount} onChange={setAmount} autoFocus={!initial && !prefill} />
      <input className="text-field" placeholder="Note (agar chaho)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      <DateRow date={date} setDate={setDate} time={time} setTime={setTime} />
      {to && to !== me && from === me && <p className="hint">{personOf(k, to).name} ko tasdeeq ka message jayega: "Haan, mil gaye".</p>}
      {err && <p className="err">{err}</p>}
      <div className="form-actions">
        {initial && onDelete && <DeleteButton onDelete={onDelete} />}
        <button className="btn primary" disabled={busy || !(amt > 0) || !to}>{initial ? 'Tabdeeli save karo' : 'Save karo'}</button>
      </div>
    </form>
  );
}

/* ---------- Entry ki tafseel ---------- */
export function GroupEntryDetail({ e, k, me, onEdit, onConfirm, onDelete }) {
  const exp = e.type === 'expense';
  const canEdit = e.createdBy === me;
  // Jis par asar ho (ya admin) ghalat entry delete kar sakta hai
  const canDelete = !canEdit && (k.admin === me || [e.paidBy, e.from, e.to, ...Object.keys(e.shares || {})].includes(me));
  const [sure, setSure] = useState(false);
  return (
    <div className="form g-detail">
      <div className="g-detail-top">
        <span className="g-detail-amt">{rs(e.amount)}</span>
        <span className="muted">{exp ? e.note || catOf(e.category).label : `${nm(k, e.from, me)} ne ${nm(k, e.to, me)} ko diye`}</span>
        <span className="hint">{dayLabel(e.date)}{e.time ? ` · ${e.time}` : ''} · likha: {nm(k, e.createdBy, me)}</span>
      </div>
      {exp ? (
        <div className="entries">
          <div className="entry small"><span className="entry-main"><span className="entry-sub">Paise diye</span><span className="entry-title">{nm(k, e.paidBy, me)}</span></span></div>
          {Object.entries(e.shares || {}).map(([id, v]) => (
            <div key={id} className="entry small">
              <span className="who-av sm" style={{ '--c': colorOf(id) }}>{personOf(k, id).name[0]}</span>
              <span className="entry-main"><span className="entry-title">{nm(k, id, me)}</span></span>
              <b>{rs(v)}</b>
            </div>
          ))}
        </div>
      ) : (
        <p className="g-conf">{e.confirmedAt ? <><CircleCheck size={16} /> {nm(k, e.to, me)} ne tasdeeq ki: paise mil gaye</> : <><Clock size={16} /> {nm(k, e.to, me)} ki tasdeeq baqi</>}</p>
      )}
      {!exp && e.to === me && !e.confirmedAt && <button className="btn primary wide" onClick={() => onConfirm(e)}>Haan, mil gaye</button>}
      {canEdit ? <button className="btn ghost wide" onClick={() => onEdit(e)}><Pencil size={16} /> Badlo / delete</button> : <p className="hint">Yeh entry {nm(k, e.createdBy, me)} ne likhi hai, wohi badal sakta hai.</p>}
      {canDelete && onDelete && (sure
        ? <button className="btn danger sure wide" onClick={() => onDelete(e)}>Haan, delete karo</button>
        : <button className="btn ghost wide" onClick={() => setSure(true)}>Ghalat hai? Delete karo</button>)}
    </div>
  );
}

/* ---------- Naya group ---------- */
export function NewGroupForm({ friends, onCreate }) {
  const [name, setName] = useState('');
  const [pick, setPick] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (ev) => {
    ev.preventDefault(); setErr('');
    if (name.trim().length < 2) return setErr('Group ka naam likho.');
    setBusy(true);
    try { await onCreate(name.trim(), pick); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <form className="form" onSubmit={submit}>
      <label className="field"><span className="field-label">Group ka naam</span>
        <input className="text-field" placeholder="Murree trip, Flat 4B, Office lunch..." value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
      </label>
      <div className="field">
        <span className="field-label">Doston ko bulao {pick.length ? `(${pick.length})` : ''}</span>
        {friends.length === 0 ? <p className="hint">Abhi koi dost nahi. Group bana kar link ya QR se log bulao.</p> : (
          <div className="g-pick">
            {friends.map((f) => {
              const on = pick.includes(f.id);
              return (
                <button type="button" key={f.id} className={'g-person' + (on ? ' on' : '')} onClick={() => setPick((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))}>
                  <span className="who-av sm" style={{ '--c': colorOf(f.id) }}>{on ? <Check size={16} /> : f.name[0]}</span>
                  <span>{f.name}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="hint">Unhein dawat jayegi. Baad mein link, QR ya sirf naam se bhi log jod sakte ho.</p>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn primary" disabled={busy || name.trim().length < 2}><Users size={18} /> Group banao</button>
    </form>
  );
}

/* ---------- Group ki maloomat: log, darkhwastein, bulao ---------- */
export function GroupInfo({ k, me, friends, onRename, onInvite, onGhost, onShareLink, onShowQr, onApprove, onReject, onRemove, onLeave, onClaimLink }) {
  const admin = k.admin === me;
  const [view, setView] = useState('');
  const [txt, setTxt] = useState('');
  const [pick, setPick] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [approveAs, setApproveAs] = useState(null);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); setView(''); setTxt(''); setPick([]); } catch (e) { setErr(e.message); } setBusy(false); };
  const notIn = friends.filter((f) => !k.members.includes(f.id));
  const ghosts = k.people.filter((p) => p.ghost);

  if (view === 'rename') return (
    <form className="form" onSubmit={(ev) => { ev.preventDefault(); run(() => onRename(txt)); }}>
      <label className="field"><span className="field-label">Group ka naam</span><input className="text-field" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={40} autoFocus /></label>
      {err && <p className="err">{err}</p>}
      <div className="form-actions"><button type="button" className="btn ghost" onClick={() => setView('')}>Wapis</button><button className="btn primary" disabled={busy || txt.trim().length < 2}>Save</button></div>
    </form>
  );
  if (view === 'ghost') return (
    <form className="form" onSubmit={(ev) => { ev.preventDefault(); run(() => onGhost(txt)); }}>
      <label className="field"><span className="field-label">Naam (jo app par nahi)</span><input className="text-field" placeholder="Jaise: Usman" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={30} autoFocus /></label>
      <p className="hint">Is naam ka hisaab aap rakh sakte ho. Baad mein use link bhejo, woh app par aa kar isi naam ki jagah le lega.</p>
      {err && <p className="err">{err}</p>}
      <div className="form-actions"><button type="button" className="btn ghost" onClick={() => setView('')}>Wapis</button><button className="btn primary" disabled={busy || txt.trim().length < 2}>Jodo</button></div>
    </form>
  );
  if (view === 'friends') return (
    <div className="form">
      {notIn.length === 0 ? <p className="hint">Sab dost pehle se group mein hain ya koi dost nahi. Link ya QR se bulao.</p> : (
        <div className="g-pick">
          {notIn.map((f) => { const on = pick.includes(f.id); return (
            <button type="button" key={f.id} className={'g-person' + (on ? ' on' : '')} onClick={() => setPick((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))}>
              <span className="who-av sm" style={{ '--c': colorOf(f.id) }}>{on ? <Check size={16} /> : f.name[0]}</span><span>{f.name}</span>
            </button>); })}
        </div>
      )}
      {err && <p className="err">{err}</p>}
      <div className="form-actions"><button type="button" className="btn ghost" onClick={() => setView('')}>Wapis</button><button className="btn primary" disabled={busy || !pick.length} onClick={() => run(() => onInvite(pick))}>Dawat bhejo</button></div>
    </div>
  );

  return (
    <div className="form g-info">
      <div className="me-card" style={{ '--c': colorOf(k.id) }}>
        <span className="who-av"><Users size={20} /></span>
        <div><strong>{k.name}</strong><small>{k.members.length} log · admin: {nm(k, k.admin, me)}</small></div>
        {admin && <button className="icon-btn" aria-label="Naam badlo" onClick={() => { setTxt(k.name); setView('rename'); }}><Pencil size={17} /></button>}
      </div>

      {admin && k.pending?.length > 0 && (
        <>
          <p className="kl-label">Shamil hona chahte hain</p>
          {k.pending.map((p) => (
            <div key={p.id} className="confirm-card g-pend">
              <div><strong>{p.name}</strong><span>@{p.username}</span></div>
              {ghosts.length > 0 && (
                <select className="text-field g-as" value={approveAs?.[p.id] || ''} onChange={(e) => setApproveAs({ ...approveAs, [p.id]: e.target.value })}>
                  <option value="">Naye member ke taur par</option>
                  {ghosts.map((g) => <option key={g.id} value={g.id}>"{g.name}" ki jagah</option>)}
                </select>
              )}
              <button className="btn small ok" disabled={busy} onClick={() => run(() => onApprove(p.id, approveAs?.[p.id] || null))}><Check size={15} /> Haan</button>
              <button className="btn small ghost-s" disabled={busy} onClick={() => run(() => onReject(p.id))}><X size={15} /> Nahi</button>
            </div>
          ))}
        </>
      )}

      <p className="kl-label">Log</p>
      <div className="entries">
        {k.people.map((p) => (
          <div key={p.id} className="entry">
            <span className="who-av sm" style={{ '--c': colorOf(p.id) }}>{p.name[0]}</span>
            <span className="entry-main">
              <span className="entry-title">{p.id === me ? `${p.name} (aap)` : p.name} {k.admin === p.id && <Crown size={13} className="g-crown" />}</span>
              <span className="entry-sub">{p.ghost ? 'App par nahi (sirf naam)' : p.username ? '@' + p.username : ''}</span>
            </span>
            {admin && p.ghost && <button className="btn small ghost-s" onClick={() => onClaimLink(p)}><Send size={14} /> Link</button>}
            {admin && p.id !== me && <button className="icon-btn danger" aria-label="Nikalo" onClick={() => run(() => onRemove(p))}><X size={17} /></button>}
          </div>
        ))}
      </div>

      <p className="kl-label">Log bulao</p>
      <div className="chooser g-add">
        {admin && <button onClick={() => setView('friends')}><span className="ch-icon entry-icon m-in"><UserPlus size={20} /></span><span><strong>Doston mein se</strong><small>Unhein dawat jayegi</small></span></button>}
        <button onClick={onShareLink}><span className="ch-icon entry-icon m-mv2"><Link2 size={20} /></span><span><strong>Link bhejo</strong><small>WhatsApp group mein daalo{admin ? '' : '. Admin manzoor karega'}</small></span></button>
        <button onClick={onShowQr}><span className="ch-icon entry-icon m-mv"><QrCode size={20} /></span><span><strong>QR dikhao</strong><small>Saamne wala scan kare</small></span></button>
        {admin && <button onClick={() => setView('ghost')}><span className="ch-icon entry-icon m-gray"><UserRound size={20} /></span><span><strong>Sirf naam se</strong><small>Jo app par nahi</small></span></button>}
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn danger wide" disabled={busy} onClick={() => run(onLeave)}><LogOut size={17} /> Group chhoro</button>
      <p className="hint">Group sirf tab chhor sakte ho jab aap ka hisaab barabar ho.</p>
    </div>
  );
}

/* ---------- Group ka link / QR khola ---------- */
export function GroupJoin({ info, onJoin, onOpen, onDone }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="form link-accept">
      <span className="who-av huge" style={{ '--c': colorOf(info.group.id) }}><Users size={30} /></span>
      <p className="sheet-text"><b>{info.group.name}</b><br /><span className="muted">{info.group.count} log · admin: {info.group.admin}</span></p>
      {info.ghost && <p className="hint">Aap is group mein <b>"{info.ghost}"</b> ki jagah shamil honge. Us naam ka sara hisaab aap ka ho jayega.</p>}
      {err && <p className="err">{err}</p>}
      {info.member ? <button className="btn primary wide" onClick={() => onOpen(info.group.id)}>Group kholo</button>
        : info.pending ? <p className="hint">Darkhwast bheji hui hai. Admin manzoor karega to group khul jayega.</p>
        : <button className="btn primary wide" disabled={busy} onClick={async () => { setBusy(true); try { await onJoin(); } catch (e) { setErr(e.message); } setBusy(false); }}>{info.ghost ? 'Shamil ho jao' : 'Shamil hone ki darkhwast bhejo'}</button>}
      <button className="btn ghost wide" onClick={onDone}>Abhi nahi</button>
    </div>
  );
}
