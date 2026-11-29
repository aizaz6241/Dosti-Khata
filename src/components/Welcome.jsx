// Pehli screen: Google se login, bina login shuru, ya doosre phone se QR. (Purana naam + PIN wala login band:
// dono purane accounts Google se jud chuke, aur naye logon ke liye woh sirf uljhan tha.)
import { t_ } from '../i18n.js';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { GoogleButton } from '../google';
import { QrScan } from './AddFriend';
import { QrCode } from 'lucide-react';

export default function Welcome({ busy, onGoogle, onGuest, onLink, welcomeErr }) {
  const [scan, setScan] = useState(false);
  const [scanErr, setScanErr] = useState('');
  if (scan) {
    return (
      <div className="lock welcome">
        <div className="lock-top"><h1>{t_("Doosre phone se jodo")}</h1><p className="tagline">{t_("Purane phone par: Settings > Devices > Naya device jodo. Wahan ka QR yahan scan karo.")}</p></div>
        <QrScan hint={t_("Purane phone ka QR camera ke saamne rakho")} onCode={(c) => { if (c.startsWith('d.')) { setScan(false); onLink(c); } else setScanErr(t_("Yeh device jodne wala QR nahi. Settings > Devices wala QR scan karo.")); }} />
        {scanErr && <p className="err">{scanErr}</p>}
        <button className="btn wide ghost" onClick={() => { setScan(false); setScanErr(''); }}>{t_("Wapis")}</button>
      </div>
    );
  }
  return (
    <div className="lock welcome">
      <motion.div className="lock-top" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <img src="/icons/icon-192.png" alt="" className="lock-logo" />
        <h1>{t_("Dosti Khata")}</h1>
        <p className="tagline">{t_("Hisaab saaf, dosti pakki")}</p>
      </motion.div>
      <motion.div className="welcome-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <GoogleButton onCredential={onGoogle} />
        <p className="hint">{t_("Google se login karo to data mehfooz: naye phone par bhi wapis mil jayega.")}</p>
        <div className="or-line"><span>{t_("ya")}</span></div>
        <button className="btn wide ghost" onClick={onGuest} disabled={busy}>{t_("Bina login shuru karo")}</button>
        <p className="hint">{t_("Google baad mein bhi jod sakte ho.")}</p>
        <div className="or-line"><span>{t_("pehle se account hai?")}</span></div>
        <button className="btn wide ghost" onClick={() => setScan(true)} disabled={busy}><QrCode size={18} />{' '}{t_("Doosre phone se jodo (QR)")}</button>
        {welcomeErr && <p className="err">{welcomeErr}</p>}
      </motion.div>
      <p className="brand">by <b>{t_("EZOX")}</b></p>
    </div>
  );
}
