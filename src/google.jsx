// Google ka "Continue with Google" button (Google Identity Services).
// Ek waqt mein ek hi button screen par hota hai (welcome ya "Google jodo" sheet).
import { t_ } from './i18n.js';
import { useEffect, useRef, useState } from 'react';
import { api } from './lib';

let loading = null;
let handler = null; // abhi wala button ka callback
let inited = '';

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loading = null; reject(new Error(t_("Google load nahi hua. Internet check karo."))); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

let cfg = null;
async function clientId() {
  if (!cfg) cfg = api('/auth/config').catch((e) => { cfg = null; throw e; });
  return (await cfg).googleClientId;
}

export function GoogleButton({ onCredential, text = 'continue_with' }) {
  const box = useRef(null);
  const [err, setErr] = useState('');
  const cb = useRef(onCredential); cb.current = onCredential;

  useEffect(() => {
    let dead = false;
    handler = (r) => r?.credential && cb.current(r.credential);
    (async () => {
      try {
        const id = await clientId();
        await loadGis();
        if (dead || !box.current) return;
        if (inited !== id) {
          window.google.accounts.id.initialize({ client_id: id, callback: (r) => handler?.(r), ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true });
          inited = id;
        }
        box.current.innerHTML = '';
        window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text, locale: 'en', width: Math.min(320, box.current.offsetWidth || 300) });
      } catch (e) { if (!dead) setErr(e.message || t_("Google load nahi hua.")); }
    })();
    return () => { dead = true; };
  }, [text]);

  return (
    <div className="g-wrap">
      <div ref={box} className="g-btn" />
      {err && <p className="err">{err}</p>}
    </div>
  );
}
