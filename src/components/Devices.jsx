// Jude hue devices (WhatsApp ki tarah): list, har device ki tafseel, QR se naya device jodo, log out
import { t_, LANG } from '../i18n.js';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Smartphone, Monitor, Tablet, QrCode, LogOut, MapPin, Clock, ChevronRight, ShieldCheck, RefreshCw, PenLine, LogIn } from 'lucide-react';
import { api } from '../lib';

const iconOf = (name = '') => (/iPad|Tablet/.test(name) ? Tablet : /Windows|Mac|Linux|Chromebook/.test(name) ? Monitor : Smartphone);

let regionNames = null;
const countryName = (cc) => {
  if (!cc) return '';
  try { regionNames = regionNames || new Intl.DisplayNames([LANG === 'ur' ? 'ur' : 'en'], { type: 'region' }); return regionNames.of(cc) || cc; } catch { return cc; }
};
export const placeLabel = (p = {}) => [p.city, p.region && p.region !== p.city ? p.region : '', countryName(p.country)].filter(Boolean).join(', ') || t_("Jagah maloom nahi");

export function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (!iso || Number.isNaN(m)) return '';
  if (m < 3) return t_("Abhi active");
  if (m < 60) return t_("{0} min pehle", m);
  if (m < 48 * 60) return t_("{0} ghante pehle", Math.round(m / 60));
  return t_("{0} din pehle", Math.round(m / 1440));
}
const when = (iso) => { try { return new Date(iso).toLocaleString(LANG === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch { return iso; } };

const VIA = () => ({ google: t_("Google se login"), guest: t_("Naya account (bina login)"), pin: t_("Purane PIN se login"), link: t_("QR se joda gaya"), upgrade: t_("Pehle se login tha") });
const eventText = (e) => ({
  google: t_("Google se login hua"), guest: t_("Naya account bana (bina login)"), pin: t_("Purane PIN se login hua"),
  link: e.d ? t_("QR se joda gaya ({0} ne QR dikhaya)", e.d) : t_("QR se joda gaya"), upgrade: t_("Pehle se login tha, list mein aaya"),
  linked: t_("Is se naya device joda: {0}", e.d || '?'), removed: t_("Is ne device hataya: {0}", e.d || '?'),
  others_out: t_("Is ne baqi sab devices se log out kiya"), unlock: t_("App lock Google se khola"),
}[e.w] || e.w);

export function DevicesSheet({ onOpen, onLink, onToken, say }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => api('/devices').then((r) => { setD(r); setErr(''); }).catch((e) => setErr(e.message));
  // Server badlav par khud batata hai (live); yeh 60 second wali check sirf bachao ke liye
  useEffect(() => { load(); const t = setInterval(load, 60000); window.addEventListener('khata:devices', load); return () => { clearInterval(t); window.removeEventListener('khata:devices', load); }; }, []);
  if (!d) return <div className="dev-sheet">{err ? <p className="err">{err}</p> : <span className="spinner" />}</div>;
  const n = d.list.length; const full = n >= d.max;
  const others = n - (d.list.some((x) => x.current) ? 1 : 0);
  const outAll = async () => {
    if (!sure) { setSure(true); return; }
    setBusy(true);
    try { const r = await api('/devices/logout-others', { method: 'POST', body: {} }); onToken(r.token); say(t_("Baqi sab devices se log out ho gaya")); setSure(false); await load(); }
    catch (e) { say(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="dev-sheet">
      <div className="dev-count">
        <div><b>{t_("{0} / {1} devices jude hain", n, d.max)}</b><small>{t_("Ek account zyada se zyada {0} devices par chal sakta hai", d.max)}</small></div>
        <span className="dev-dots">{Array.from({ length: d.max }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
      </div>
      <div className="entries dev-list">
        {d.list.map((x, i) => {
          const I = iconOf(x.name);
          const live = Date.now() - Date.parse(x.lastSeen) < 3 * 60000;
          return (
            <motion.button key={x.id} className={'entry dev-row' + (x.current ? ' cur' : '')} onClick={() => onOpen(x)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <span className="dev-ic"><I size={20} />{live && <i className="dev-live" />}</span>
              <span className="entry-main">
                <span className="entry-title">{x.name}{x.app ? <small className="dev-app">{t_("App")}</small> : null}{x.current && <small className="dev-cur">{t_("Yeh device")}</small>}</span>
                <span className="entry-sub"><MapPin size={12} />{' '}{placeLabel(x.place)}{' · '}{x.current ? t_("Abhi active") : ago(x.lastSeen)}</span>
              </span>
              <ChevronRight size={18} className="dev-go" />
            </motion.button>
          );
        })}
        {n === 0 && <p className="hint">{t_("Abhi koi device list mein nahi.")}</p>}
      </div>
      <button className="btn primary wide" onClick={onLink} disabled={full}><QrCode size={18} />{' '}{t_("Naya device jodo (QR)")}</button>
      {full && <p className="hint warn-text">{t_("{0} devices poore hain. Naya jodne se pehle koi purana hatao.", d.max)}</p>}
      <p className="hint">{t_("Naye phone / computer par app kholo, \"Doosre phone se jodo\" dabao, aur yahan wala QR scan karo.")}</p>
      {others > 0 && (
        <button className={'btn wide ' + (sure ? 'danger sure' : 'ghost danger-text')} onClick={outAll} disabled={busy}>
          <LogOut size={18} />{' '}{sure ? t_("Pakka? Dobara dabao") : t_("Baqi sab devices se log out")}
        </button>
      )}
    </div>
  );
}

export function DeviceDetail({ d, onBack, say }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const I = iconOf(d.name);
  const out = async () => {
    if (!sure) { setSure(true); return; }
    setBusy(true);
    try { await api(`/devices/${encodeURIComponent(d.id)}/logout`, { method: 'POST', body: {} }); say(t_("{0} se log out ho gaya", d.name)); onBack(); }
    catch (e) { say(e.message); setBusy(false); }
  };
  const ev = [...(d.events || [])].reverse();
  return (
    <div className="dev-detail">
      <div className="dev-hero">
        <span className="dev-ic big"><I size={28} /></span>
        <div><b>{d.name}</b><small>{d.current ? t_("Yeh device (jis par abhi aap ho)") : d.app ? t_("App") : t_("Browser")}</small></div>
      </div>
      <div className="dev-facts">
        <div><LogIn size={15} /><span>{t_("Kaise juda")}</span><b>{VIA()[d.via] || d.via}</b></div>
        <div><Clock size={15} /><span>{t_("Pehli dafa")}</span><b>{when(d.createdAt)}</b></div>
        <div><RefreshCw size={15} /><span>{t_("Aakhri dafa")}</span><b>{d.current ? t_("Abhi active") : `${ago(d.lastSeen)} · ${when(d.lastSeen)}`}</b></div>
        <div><MapPin size={15} /><span>{t_("Jagah")}</span><b>{placeLabel(d.place)}</b></div>
        <div><ShieldCheck size={15} /><span>{t_("IP")}</span><b className="mono">{d.ip || '?'}</b></div>
        <div><PenLine size={15} /><span>{t_("Kaam")}</span><b>{t_("{0} dafa kuch likha / badla", d.writes || 0)}</b></div>
      </div>
      <h3 className="dev-h">{t_("Activities")}</h3>
      <ul className="dev-events">
        {ev.map((e, i) => <li key={i}><span>{eventText(e)}</span><small>{when(e.at)}</small></li>)}
      </ul>
      {!d.current && (
        <button className={'btn wide ' + (sure ? 'danger sure' : 'ghost danger-text')} onClick={out} disabled={busy}>
          <LogOut size={18} />{' '}{sure ? t_("Pakka? Dobara dabao") : t_("Is device se log out karo")}
        </button>
      )}
      <button className="btn ghost wide" onClick={onBack}>{t_("Wapis")}</button>
    </div>
  );
}

// Purane phone par QR: naya phone isay scan karta hai. 2 minute, ek dafa. Jud gaya to khud pata chal jata hai.
export function LinkDeviceQr({ onDone }) {
  const [img, setImg] = useState('');
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(0);
  const base = useRef(null);
  const load = async () => {
    setErr('');
    try {
      const r = await api('/devices/link-code', { method: 'POST', body: {} });
      const QR = (await import('qrcode')).default;
      setImg(await QR.toDataURL(`${location.origin}/?d=${encodeURIComponent(r.code)}`, { margin: 1, width: 560, errorCorrectionLevel: 'M', color: { dark: '#1E2A78', light: '#FFFFFF' } }));
      setLeft(r.ttl - 5);
    } catch (e) { setErr(e.message); setImg(''); }
  };
  useEffect(() => {
    load();
    api('/devices').then((r) => { base.current = r.list.map((x) => x.id); }).catch(() => {});
    const poll = setInterval(() => {
      api('/devices').then((r) => { if (base.current && r.list.some((x) => !base.current.includes(x.id))) onDone(); }).catch(() => {});
    }, 3000);
    return () => clearInterval(poll);
  }, []);
  useEffect(() => {
    if (!img) return;
    const t = setInterval(() => setLeft((s) => { if (s <= 1) { load(); return 0; } return s - 1; }), 1000);
    return () => clearInterval(t);
  }, [img]);
  return (
    <div className="qr-box">
      <ol className="dev-steps">
        <li>{t_("Naye phone / computer par Dosti Khata kholo")}</li>
        <li>{t_("Pehli screen par \"Doosre phone se jodo\" dabao")}</li>
        <li>{t_("Yeh QR scan karo: wahan bhi yahi account khul jayega")}</li>
      </ol>
      <div className="qr-card">{img ? <img src={img} alt="QR" /> : err ? null : <span className="spinner" />}</div>
      {err ? <p className="err">{err}</p> : <p className="hint"><RefreshCw size={12} />{' '}{t_("Hifazat ke liye QR har 2 minute baad badalta hai")}{left ? ` (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})` : ''}</p>}
      <p className="hint warn-text">{t_("Yeh QR kisi aur ko na dikhao: is se aap ka account khul jata hai.")}</p>
    </div>
  );
}
