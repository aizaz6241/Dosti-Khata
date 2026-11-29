// WhatsApp par bhejo: message dekho / badlo, number (ya contact se chuno), phir app chuno
import { t_ } from '../i18n.js';
import { useState } from 'react';
import { MessageCircle, Briefcase, Smartphone, Contact, Share2 } from 'lucide-react';
import { openWhatsApp, normPhone, isAndroid, isIOS, lastWaApp, canPickContact, pickContact } from '../whatsapp';

export default function WaSend({ text: initialText, phone: initialPhone = '', name = '', askPhone = true, onSent }) {
  const [text, setText] = useState(initialText);
  const [phone, setPhone] = useState(initialPhone);
  const [who, setWho] = useState(name);
  const [err, setErr] = useState('');
  const last = lastWaApp();
  const bad = phone && !normPhone(phone);
  const pick = async () => {
    setErr('');
    try { const c = await pickContact(); if (c) { setPhone(c.phone); if (c.name) setWho(c.name); if (!c.phone) setErr(t_("Is contact mein number nahi.")); } }
    catch { setErr(t_("Contact nahi khula. Number khud likh do.")); }
  };
  const go = (app) => { if (bad) { setErr(t_("Number sahi nahi lag raha (jaise 0300 1234567).")); return; } openWhatsApp({ phone, text, app }); onSent?.(); };
  const apps = isAndroid()
    ? [['wa', t_("WhatsApp"), MessageCircle], ['wab', t_("WhatsApp Business"), Briefcase], ['any', t_("Koi aur (clone / dual)"), Smartphone]]
    : isIOS() ? [['wa', t_("WhatsApp"), MessageCircle], ['wab', t_("WhatsApp Business"), Briefcase]] : [['wa', t_("WhatsApp kholo"), MessageCircle]];
  const ordered = [...apps].sort((a, b) => (b[0] === last) - (a[0] === last));
  return (
    <div className="form wa-send">
      {askPhone && (
        <div className="wa-to">
          <span className="set-lbl">{t_("Kis ko")}{who ? `: ${who}` : ''}</span>
          <div className="wa-to-row">
            <input className="text-field" inputMode="tel" placeholder={t_("Number (jaise 0300 1234567)")} value={phone} onChange={(e) => { setPhone(e.target.value); setErr(''); }} maxLength={20} />
            {canPickContact() && <button type="button" className="btn ghost wa-pick" onClick={pick}><Contact size={18} />{' '}{t_("Contacts")}</button>}
          </div>
          {!phone && <small className="hint">{t_("Number na ho to WhatsApp khul kar bande ko chun lena.")}</small>}
        </div>
      )}
      <span className="set-lbl">{t_("Message")}</span>
      <textarea className="text-field wa-msg" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <span className="set-lbl">{t_("Kis app mein kholna hai?")}</span>
      <div className="wa-apps">
        {ordered.map(([id, l, I]) => (
          <button key={id} type="button" className={'wa-app' + (id === last ? ' last' : '') + (id === 'wab' ? ' biz' : id === 'any' ? ' any' : '')} onClick={() => go(id)}>
            <span><I size={20} /></span><b>{l}</b>{id === last && <small>{t_("Pichli dafa")}</small>}
          </button>
        ))}
      </div>
      {navigator.share && <button type="button" className="btn ghost wide" onClick={async () => { try { await navigator.share({ text }); onSent?.(); } catch { /* band kar diya */ } }}><Share2 size={17} />{' '}{t_("Kisi aur app se bhejo")}</button>}
    </div>
  );
}
