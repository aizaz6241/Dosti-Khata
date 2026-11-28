// Pehli screen: Google se login, ya bina login shuru. Purane accounts (naam + PIN) ka raasta neeche chhota sa.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock } from '../screens';
import { GoogleButton } from '../google';

export default function Welcome({ people, colors, onLogin, error, busy, onGoogle, onGuest, welcomeErr }) {
  const [old, setOld] = useState(false);
  if (old) return <Lock people={people} colors={colors} onLogin={onLogin} error={error} busy={busy} onBack={() => setOld(false)} />;
  return (
    <div className="lock welcome">
      <motion.div className="lock-top" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <img src="/icons/icon-192.png" alt="" className="lock-logo" />
        <h1>Dosti Khata</h1>
        <p className="tagline">Hisaab saaf, dosti pakki</p>
      </motion.div>
      <motion.div className="welcome-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <GoogleButton onCredential={onGoogle} />
        <p className="hint">Google se login karo to data mehfooz: naye phone par bhi wapis mil jayega.</p>
        <div className="or-line"><span>ya</span></div>
        <button className="btn wide ghost" onClick={onGuest} disabled={busy}>Bina login shuru karo</button>
        <p className="hint">Google baad mein bhi jod sakte ho.</p>
        {welcomeErr && <p className="err">{welcomeErr}</p>}
      </motion.div>
      <button className="link-btn" onClick={() => setOld(true)}>Purana account (naam + PIN)</button>
      <p className="brand">by <b>EZOX</b></p>
    </div>
  );
}
