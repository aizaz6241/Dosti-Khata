// Business payout: aap ka finance software payout record kare to seedha Binance (ya chuna hua) account mein aamdani
import { t_ } from '../i18n.js';
import { useEffect, useState } from 'react';
import { Copy, KeyRound, Link2, Trash2, Check, UserPlus, X } from 'lucide-react';
import { api } from '../lib';
import { idOf } from '../../server/money.js';

export default function PayoutSheet({ accounts, say, owner }) {
  const [st, setSt] = useState(null);
  const [acc, setAcc] = useState(() => (accounts.find((a) => a.currency === 'USDT') ? idOf(accounts.find((a) => a.currency === 'USDT')) : ''));
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/me/hook').then(setSt).catch(() => setSt({ active: false, offline: true })); }, []);
  const url = `${location.origin}/api/hook/payout`;
  const accName = (id) => accounts.find((a) => idOf(a) === id);
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); say(t_("Copy ho gaya")); } catch { say(t_("Copy nahi hua, haath se select karo")); } };
  const make = async () => {
    setBusy(true);
    try { const r = await api('/me/hook', { method: 'POST', body: { accountId: acc } }); setKey(r.key); setSt({ active: true, accountId: r.accountId, hint: r.hint, count: 0 }); }
    catch (e) { say(e.message); }
    setBusy(false);
  };
  const off = async () => { setBusy(true); try { await api('/me/hook', { method: 'DELETE' }); setSt({ active: false }); setKey(''); say(t_("Connection band, purani key ab kaam nahi karegi")); } catch (e) { say(e.message); } setBusy(false); };
  const a = st?.accountId ? accName(st.accountId) : null;
  const sample = JSON.stringify({ id: 'bz_payout_123456', amount: 125.5, currency: a?.currency || 'USDT', date: '2026-12-01T14:20:00+05:00', forMonth: '2026-11', note: t_("Bazario payout — November 2026"), source: 'bazario' }, null, 2);
  const revSample = JSON.stringify({ id: 'bz_payout_123456', reason: t_("Wrong amount"), date: '2026-12-02T10:00:00+05:00' }, null, 2);
  if (!st) return <p className="hint center">{t_("Load ho raha hai...")}</p>;
  if (st.offline) return <p className="hint center">{t_("Is ke liye internet chahiye.")}</p>;
  return (
    <div className="form payout">
      <p className="hint">{t_("Aap ka business software jab payout record kare, woh is app ko ek chhota sa message bheje. App khud \"Aamdani\" likh degi (Karobar), aur aap ko notification aayegi. Ek hi payout do dafa aaye to bhi ek hi baar likha jayega.")}</p>
      {!st.active || key ? null : (
        <div className="bk-top ok"><Link2 size={20} /><span><b>{t_("Connected:")}{' '}{a ? a.name : t_("account mit gaya")}</b><small>{t_("Key ...")}{st.hint}. {st.count ? t_("{0} payout aa chuke", st.count) : t_("Abhi tak koi payout nahi aaya")}{st.last ? `, aakhri ${new Date(st.last).toLocaleDateString('en-GB')}` : ''}</small></span></div>
      )}
      {(!st.active || key) && !key && (
        <div className="field">
          <span className="field-label">{t_("Payout kis account mein aaye?")}</span>
          <div className="chips">{accounts.filter((x) => !x.archived).map((x) => <button type="button" key={idOf(x)} className={'chip' + (acc === idOf(x) ? ' on' : '')} onClick={() => setAcc(idOf(x))}>{x.name} ({x.currency})</button>)}</div>
          <button type="button" className="btn primary wide" disabled={!acc || busy} onClick={make}><KeyRound size={17} />{' '}{t_("Secret key banao")}</button>
        </div>
      )}
      {key && (
        <div className="key-box">
          <p className="b-msg warn">{t_("Ye key sirf abhi dikh rahi hai. Copy kar ke apne software mein (secret jagah) rakh lo.")}</p>
          <code className="code" onClick={() => copy(key)}>{key}</code>
          <button type="button" className="btn ghost wide" onClick={() => copy(key)}><Copy size={16} />{' '}{t_("Key copy karo")}</button>
        </div>
      )}
      {st.active && (
        <div className="dev">
          <details className="dev-more" open={!!key}>
          <summary>{t_("Developer ke liye tareeqa (API)")}</summary>
          <div>
          <p className="hint">{t_("Payout record hote hi ye request bhejo (HTTPS POST):")}</p>
          <code className="code" onClick={() => copy(url)}>{t_("POST")}{' '}{url}</code>
          <code className="code">{t_("Authorization: Bearer")}{' '}{key || t_("dk_...(aap ki key)")}{'\n'}{t_("Content-Type: application/json")}</code>
          <code className="code pre">{sample}</code>
          <p className="hint"><b>id</b>{' '}{t_("har payout ka apna,")}{' '}<b>amount</b>{' '}{t_("(2 decimal tak),")}{' '}<b>currency</b> {a?.currency || 'USDT'}, <b>forMonth</b> (YYYY-MM), <b>date</b>, <b>note</b>, <b>source</b>{t_(". Jawab: 201 created, 200 duplicate, 409 conflict (same id, alag amount).")}</p>
          <p className="hint">{t_("Ghalat payout wapas:")}{' '}<b>{t_("POST")}{' '}{url}/reverse</b></p>
          <code className="code pre">{revSample}</code>
          <p className="hint">{t_("Server jagao:")}{' '}<b>{t_("GET")}{' '}{location.origin}/api/hook/health</b>{t_(". Haal dekho:")}{' '}<b>{t_("GET")}{' '}{url}/&lt;id&gt;</b>{' '}{t_("(key ke saath). Check ke liye body mein")}{' '}<b>{t_("\"test\": true")}</b>{' '}{t_("(save nahi hota).")}</p>
          <button type="button" className="btn ghost wide" onClick={() => copy(`curl -X POST ${url} -H "Authorization: Bearer ${key || 'KEY'}" -H "Content-Type: application/json" -d '${JSON.stringify(JSON.parse(sample))}'`)}><Copy size={16} />{' '}{t_("Poori misaal (curl) copy karo")}</button>
          </div>
          </details>
          <div className="form-actions">
            <button type="button" className="btn danger" disabled={busy} onClick={off}><Trash2 size={16} />{' '}{t_("Connection band karo")}</button>
            {!key && <button type="button" className="btn ghost" disabled={busy} onClick={() => setSt({ ...st, active: false })}><KeyRound size={16} />{' '}{t_("Key badlo (purani foran band)")}</button>}
          </div>
        </div>
      )}
      {key && <button type="button" className="btn primary wide" onClick={() => setKey('')}><Check size={17} />{' '}{t_("Key save kar li")}</button>}
      {owner && <PayoutAccess say={say} />}
    </div>
  );
}

// Sirf maalik (Aizaz): kis kis ke account par Business payout ka option dikhe
function PayoutAccess({ say }) {
  const [list, setList] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [sug, setSug] = useState([]);
  // Likhte hi milte julte log (pehle apne khaton wale dost)
  useEffect(() => {
    const q = name.trim().replace(/^@/, '');
    if (!q) { setSug([]); return undefined; }
    const t = setTimeout(() => { api('/payout-access/search?q=' + encodeURIComponent(q)).then((r) => setSug(r.list || [])).catch(() => setSug([])); }, 220);
    return () => clearTimeout(t);
  }, [name]);
  const load = () => api('/payout-access').then((r) => setList(r.list)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const add = async (e, uname) => {
    e?.preventDefault?.();
    const un = uname || name;
    if (!un.trim()) return;
    setBusy(true);
    try { const r = await api('/payout-access', { method: 'POST', body: { username: un } }); setName(''); setSug([]); say(t_("{0} ko Business payout ka option mil gaya", r.user.name)); await load(); }
    catch (err) { say(err.message); }
    setBusy(false);
  };
  const del = async (u) => { try { await api(`/payout-access/${encodeURIComponent(u.id)}`, { method: 'DELETE' }); say(t_("{0} se option hata diya", u.name)); await load(); } catch (err) { say(err.message); } };
  return (
    <div className="payout-access">
      <span className="set-lbl">{t_("Doston ko yeh option do")}</span>
      <p className="hint">{t_("Jis ka username likho, us ke account mein More > Business payout aa jayega. Woh app dobara khole, phir apni key bana sakta hai.")}</p>
      <form className="pa-row" onSubmit={add}>
        <input className="text-field" placeholder={t_("@username")} value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoComplete="off" maxLength={24} />
        <button className="btn primary" disabled={busy || !name.trim()}><UserPlus size={17} />{' '}{t_("Do")}</button>
      </form>
      {sug.length > 0 && (
        <div className="pa-sug">
          {sug.map((u) => (
            <button key={u.id} type="button" className="pa-item pa-pick" disabled={busy} onClick={() => add(null, u.username)}>
              <span className="who-av sm" style={{ '--c': '#3442B8' }}>{(u.name || '?')[0]}</span>
              <span className="pa-t"><b>{u.name}</b><small>@{u.username}{u.friend ? ' · ' + t_("Khate wala dost") : ''}</small></span>
              <span className="pa-give"><UserPlus size={15} />{' '}{t_("Do")}</span>
            </button>
          ))}
        </div>
      )}
      {list && list.length > 0 && (
        <div className="pa-list">
          {list.map((u) => (
            <div key={u.id} className="pa-item">
              <span className="who-av sm" style={{ '--c': '#3442B8' }}>{(u.name || '?')[0]}</span>
              <span className="pa-t"><b>{u.name}</b><small>{u.username ? '@' + u.username : ''}</small></span>
              <button type="button" className="btn ghost sm" onClick={() => del(u)} aria-label={t_("Hatao")}><X size={16} /></button>
            </div>
          ))}
        </div>
      )}
      <p className="hint">{t_("Aap aur Abdullah (purane accounts) ke paas yeh option hamesha hai.")}</p>
    </div>
  );
}
