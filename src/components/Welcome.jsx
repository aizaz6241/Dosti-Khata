// Pehli screen: Google se login, ya bina login shuru. Purane accounts (naam + PIN) ka raasta neeche chhota sa.
import { t_ } from '../i18n.js';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock } from '../screens';
import { GoogleButton } from '../google';
import { LS } from '../lib';
import { QrScan } from './AddFriend';
import { QrCode } from 'lucide-react';

export default function Welcome({ people, colors, onLogin, error, busy, onGoogle, onGuest, onLink, welcomeErr }) {
  const [old, setOld] = useState(false);
  const [scan, setScan] = useState(false);
  const [scanErr, setScanErr] = useState('');
  const last = people.find((p) => p.id === LS.get('khata.lastUser')); // is phone par pehle purana account chala tha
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
  if (old) return <Lock people={people} colors={colors} onLogin={onLogin} error={error} busy={busy} onBack={() => setOld(false)} />;
  return (
    <div className="lock welcome">
      <motion.div className="lock-top" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <img src="/icons/icon-192.png" alt="" className="lock-logo" />
        <h1>{t_("Dosti Khata")}</h1>
        <p className="tagline">{t_("Hisaab saaf, dosti pakki")}</p>
      </motion.div>
      <motion.div className="welcome-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        {last && (
          <>
            <button className="btn wide primary" onClick={() => setOld(true)}>{last.name}{t_(": purana account kholo")}</button>
            <p className="hint">{t_("Pehle se hisaab hai? Yahan se PIN daal kar kholo, phir Settings se Google jodo.")}</p>
            <div className="or-line"><span>{t_("ya naya account")}</span></div>
          </>
        )}
        <GoogleButton onCredential={onGoogle} />
        <p className="hint">{t_("Google se login karo to data mehfooz: naye phone par bhi wapis mil jayega.")}</p>
        <div className="or-line"><span>{t_("ya")}</span></div>
        <button className="btn wide ghost" onClick={onGuest} disabled={busy}>{t_("Bina login shuru karo")}</button>
        <p className="hint">{t_("Google baad mein bhi jod sakte ho.")}</p>
        <div className="or-line"><span>{t_("pehle se account hai?")}</span></div>
        <button className="btn wide ghost" onClick={() => setScan(true)} disabled={busy}><QrCode size={18} />{' '}{t_("Doosre phone se jodo (QR)")}</button>
        {welcomeErr && <p className="err">{welcomeErr}</p>}
      </motion.div>
      <button className="link-btn" onClick={() => setOld(true)}>{t_("Purana account (naam + PIN)")}</button>
      <p className="brand">by <b>{t_("EZOX")}</b></p>
    </div>
  );
}
