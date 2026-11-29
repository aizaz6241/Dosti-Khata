// Dost jodna: QR scan, apna QR, username, WhatsApp link, link/code paste
import { t_ } from '../i18n.js';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ScanLine, QrCode, AtSign, MessageCircle, Link2, Users, RefreshCw, Camera, Contact } from 'lucide-react';
import { api } from '../lib';

export function AddFriendMenu({ onPick, canContact }) {
  const items = [
    ['scan', t_("QR scan karo"), t_("Dost saamne hai? Us ka QR scan karo, khata foran shuru"), ScanLine, 'm-in'],
    ['byuser', t_("Username se"), t_("Dost ka @username likho, use request jayegi"), AtSign, 'm-mv2'],
    canContact && ['contact', t_("Contact list se chuno"), t_("Phone ke contacts se dost chuno, usi ke WhatsApp par link jayega"), Contact, 'm-mv'],
    ['whatsapp', t_("WhatsApp par link bhejo"), t_("Dost link khole aur \"Haan\" dabaye"), MessageCircle, 'm-in'],
    ['paste', t_("Link ya code daalo"), t_("Kisi ne link bheja hai? Yahan daalo"), Link2, 'm-gray'],
    ['newgroup', t_("Group khata banao"), t_("Trip, flat, office: kai log, sab ka alag hisaab"), Users, 'm-loan'],
  ].filter(Boolean);
  return (
    <div className="chooser">
      {items.map(([id, l, d, I, c], i) => (
        <motion.button key={id} whileTap={{ scale: 0.97 }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} onClick={() => onPick(id)}>
          <span className={'ch-icon entry-icon ' + c}><I size={22} /></span>
          <span><strong>{l}</strong><small>{d}</small></span>
        </motion.button>
      ))}
    </div>
  );
}

// Link ya QR ke andar se code nikalo
export function codeFrom(text) {
  const t = String(text || '').trim();
  try {
    const u = new URL(t);
    return u.searchParams.get('q') || u.searchParams.get('k') || u.searchParams.get('d') || '';
  } catch { /* seedha code */ }
  if (/^d\.[A-Za-z0-9_-]{20,40}$/.test(t)) return t; // naya device jodne ka QR
  return /^[qljc]\.[A-Za-z0-9_-]{1,80}\.\d{10}\.[a-f0-9]{32}$/.test(t) ? t : '';
}

// Apna QR: har 4 minute naya (purane ka screenshot bekaar)
export function MyQr({ name, onScanInstead }) {
  const [img, setImg] = useState('');
  const [user, setUser] = useState('');
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(0);
  const load = async () => {
    setErr('');
    try {
      const r = await api('/khatas/qr');
      const url = `${location.origin}/?q=${encodeURIComponent(r.code)}`;
      const QR = (await import('qrcode')).default;
      setImg(await QR.toDataURL(url, { margin: 1, width: 560, errorCorrectionLevel: 'M', color: { dark: '#0F3D33', light: '#FFFFFF' } }));
      setUser(r.username || '');
      setLeft(Math.min(240, r.ttl - 20));
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!img) return;
    const t = setInterval(() => setLeft((s) => { if (s <= 1) { load(); return 0; } return s - 1; }), 1000);
    return () => clearInterval(t);
  }, [img]);
  return (
    <div className="qr-box">
      <div className="qr-card">
        {img ? <img src={img} alt={t_("Mera QR code")} /> : <span className="spinner" />}
      </div>
      <strong className="qr-name">{name}</strong>
      {user && <span className="qr-user">@{user}</span>}
      {err ? <p className="err">{err}</p> : <p className="hint"><RefreshCw size={12} />{' '}{t_("Hifazat ke liye QR har thori der baad badalta hai")}{left ? ` (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})` : ''}</p>}
      <p className="hint">{t_("Dost apni Dosti Khata app mein")}{' '}<b>{t_("+ → QR scan karo")}</b>{' '}{t_("se ise scan kare.")}</p>
      <button className="btn ghost wide" onClick={onScanInstead}><ScanLine size={18} />{' '}{t_("Main scan karunga")}</button>
    </div>
  );
}

// Camera se QR scan
export function QrScan({ onCode, hint }) {
  const video = useRef(null);
  const [err, setErr] = useState('');
  const done = useRef(false);
  useEffect(() => {
    let scanner, dead = false;
    (async () => {
      try {
        const QrScanner = (await import('qr-scanner')).default;
        if (dead || !video.current) return;
        scanner = new QrScanner(video.current, (r) => {
          const code = codeFrom(r?.data || r);
          if (code && !done.current) { done.current = true; scanner.stop(); onCode(code); }
        }, { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true, maxScansPerSecond: 8 });
        await scanner.start();
      } catch (e) {
        if (!dead) setErr(t_("Camera nahi khula. Phone ki Settings mein is app ko camera ki ijazat do, ya \"Link ya code daalo\" use karo."));
      }
    })();
    return () => { dead = true; scanner?.stop(); scanner?.destroy(); };
  }, []);
  return (
    <div className="qr-box">
      <div className="scan-wrap">
        <video ref={video} playsInline muted />
        {!err && <span className="scan-hint"><Camera size={14} />{' '}{hint || t_("Dost ka QR camera ke saamne rakho")}</span>}
      </div>
      {err && <p className="err">{err}</p>}
    </div>
  );
}

// Link khol kar: "X aap ke saath khata shuru karna chahta hai"
export function LinkAccept({ code, onAccept, onDone }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/khatas/link/info', { method: 'POST', body: { code } }).then(setInfo).catch((e) => setErr(e.message)); }, [code]);
  if (err) return <div className="form"><p className="err">{err}</p><button className="btn ghost wide" onClick={onDone}>{t_("Theek hai")}</button></div>;
  if (!info) return <div className="qr-box"><span className="spinner" /></div>;
  return (
    <div className="form link-accept">
      <span className="who-av huge" style={{ '--c': '#0F8A6E' }}>{info.from.name[0]}</span>
      <p className="sheet-text"><b>{info.from.name}</b> (@{info.from.username}{t_(") aap ke saath khata shuru karna chahta hai.")}</p>
      {info.existing
        ? <button className="btn primary wide" onClick={() => onAccept(null, info.existing)}>{t_("Khata pehle se hai, kholo")}</button>
        : <button className="btn primary wide" disabled={busy} onClick={async () => { setBusy(true); try { await onAccept(code); } catch (e) { setErr(e.message); } setBusy(false); }}>{t_("Haan, khata shuru karo")}</button>}
      <button className="btn ghost wide" onClick={onDone}>{t_("Abhi nahi")}</button>
    </div>
  );
}
