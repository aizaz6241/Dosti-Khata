// Pehli screen: Google se login, ya bina login shuru. Purane accounts (naam + PIN) ka raasta neeche chhota sa.
import { t_ } from '../i18n.js';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock } from '../screens';
import { GoogleButton } from '../google';
import { LS } from '../lib';

export default function Welcome({ people, colors, onLogin, error, busy, onGoogle, onGuest, welcomeErr }) {
  const [old, setOld] = useState(false);
  const last = people.find((p) => p.id === LS.get('khata.lastUser')); // is phone par pehle purana account chala tha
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
        {welcomeErr && <p className="err">{welcomeErr}</p>}
      </motion.div>
      <button className="link-btn" onClick={() => setOld(true)}>{t_("Purana account (naam + PIN)")}</button>
      <p className="brand">by <b>{t_("EZOX")}</b></p>
    </div>
  );
}
