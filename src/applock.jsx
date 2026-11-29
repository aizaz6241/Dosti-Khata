// App lock: PIN sirf is phone par (server par nahi). Har phone ka apna PIN.
import { t_ } from './i18n.js';
import { GoogleButton } from './google';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Delete } from 'lucide-react';
import { LS } from './lib';

const KEY = 'khata.applock';
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function derive(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, k, 256);
  return hex(bits);
}
export const hasAppLock = () => !!LS.get(KEY)?.hash;
export const clearAppLock = () => LS.del(KEY);
export async function setAppLock(pin) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  LS.set(KEY, { salt, hash: await derive(pin, salt) });
}
export async function checkAppLock(pin) {
  const l = LS.get(KEY);
  if (!l?.hash) return true;
  return (await derive(pin, l.salt)) === l.hash;
}
export const easyPin = (p) => /^(\d)\1+$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p);

export function Keypad({ onKey }) {
  return (
    <div className="keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
        k === '' ? <span key={i} /> : (
          <motion.button whileTap={{ scale: 0.9 }} key={i} className="key" onClick={() => onKey(k)} aria-label={k === 'del' ? t_("Mitao") : k}>
            {k === 'del' ? <Delete size={22} /> : k}
          </motion.button>
        )
      )}
    </div>
  );
}

// App kholte waqt PIN maango
export function AppLockScreen({ name, google, onUnlock, onLogout, onGoogleReset }) {
  const [gErr, setGErr] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [fails, setFails] = useState(0);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);

  const press = async (k) => {
    if (busy) return;
    if (k === 'del') return setPin(pin.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next); setErr('');
    if (next.length < 4) return;
    setBusy(true);
    const ok = await checkAppLock(next);
    setBusy(false);
    if (ok) return onUnlock();
    setFails(fails + 1); setPin(''); setErr(t_("PIN ghalat hai."));
    navigator.vibrate?.(60);
  };

  if (forgot) {
    return (
      <div className="lock">
        <div className="lock-top">
          <img src="/icons/icon-192.png" alt="" className="lock-logo" />
          <h1>{t_("PIN bhool gaye?")}</h1>
          {google
            ? <p>{t_("Apne Google se tasdeeq karo: lock hat jayega aur naya PIN laga sakoge. Data wahin rahega.")}</p>
            : <p className="warn-text">{t_("Aap ka account Google se juda nahi. Log out kiya to yeh data wapis nahi milega.")}</p>}
        </div>
        <div className="welcome-actions">
          {google && onGoogleReset && <GoogleButton text="continue_with" onCredential={async (c) => { setGErr(''); try { await onGoogleReset(c); } catch (e) { setGErr(e.message); } }} />}
          {gErr && <p className="err">{gErr}</p>}
          {google && <p className="hint">{t_("Ya log out kar ke Google se dobara login karo.")}</p>}
          <button className={'btn wide ' + (google ? 'ghost' : 'danger sure')} onClick={onLogout}>{google ? t_("Log out karo") : t_("Phir bhi log out karo")}</button>
          <button className="btn wide ghost" onClick={() => setForgot(false)}>{t_("Wapis")}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="lock">
      <div className="lock-top">
        <img src="/icons/icon-192.png" alt="" className="lock-logo" />
        <h1>{name}</h1>
        <p>{t_("App lock PIN likho")}</p>
      </div>
      <motion.div className="pin-dots" animate={err ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.4 }} key={err + fails}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
      </motion.div>
      <p className="lock-msg">{err || ' '}</p>
      <Keypad onKey={press} />
      <button className="link-btn" onClick={() => setForgot(true)}>{t_("PIN bhool gaye?")}</button>
    </div>
  );
}

// Settings: app lock lagao / badlo
export function AppLockForm({ google, onDone }) {
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const digits = (v) => v.replace(/\D/g, '').slice(0, 4);
  const submit = async (ev) => {
    ev.preventDefault(); setErr('');
    if (pin.length !== 4) return setErr(t_("PIN 4 hindson ka ho."));
    if (easyPin(pin)) return setErr(t_("Itna aasaan PIN nahi (1111, 1234). Koi aur rakho."));
    if (pin !== again) return setErr(t_("PIN dono dafa ek jaisa likho."));
    await setAppLock(pin);
    onDone();
  };
  return (
    <form className="form" onSubmit={submit}>
      <label className="pin-field"><span>{t_("Naya PIN")}</span><input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(digits(e.target.value))} /></label>
      <label className="pin-field"><span>{t_("PIN dobara")}</span><input type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={(e) => setAgain(digits(e.target.value))} /></label>
      {err && <p className="err">{err}</p>}
      {google
        ? <p className="hint">{t_("Yeh PIN sirf is phone ke liye hai. Bhool gaye to Google se dobara login karke naya laga sakte ho.")}</p>
        : <p className="hint warn-text">{t_("Aap ka account Google se juda nahi. PIN bhool gaye to data wapis nahi milega. Pehle Google jod lo to behtar.")}</p>}
      <button className="btn primary" disabled={!pin || !again}>{t_("PIN lagao")}</button>
    </form>
  );
}
