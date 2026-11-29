// Push notifications: is phone ko server ke saath jodna
import { t_ } from './i18n.js';
import { useCallback, useEffect, useState } from 'react';
import { api, LS } from './lib';

const b64ToBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.(t_("(display-mode: standalone)")).matches || navigator.standalone === true;

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export function usePush({ token, me }) {
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  // Pehle se on ho to server ko dobara bata do (account badla ho to bhi theek).
  // Ijazat pehle se na di ho to push ko chhedo hi mat (kuch browsers wahan atak jate hain).
  useEffect(() => {
    if (!supported || !token || !me) return;
    if (Notification.permission !== 'granted') { setOn(false); return; }
    let stop = false;
    const t = setTimeout(async () => {
      try {
        const reg = await withTimeout(navigator.serviceWorker.ready, 5000);
        if (stop) return;
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === 'granted') {
          // Har dafa app khulne par server ko dobara batane ki zaroorat nahi: wohi banda + wohi endpoint ho to hafte mein ek dafa
          const k = `${me}|${sub.endpoint}`;
          const last = LS.get('khata.pushSent');
          if (!(last?.k === k && Date.now() - last.at < 7 * 864e5)) {
            await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
            LS.set('khata.pushSent', { k, at: Date.now() });
          }
          setOn(true);
        } else setOn(false);
      } catch { /* offline ya browser masla: baad mein */ }
    }, 1500);
    return () => { stop = true; clearTimeout(t); };
  }, [supported, token, me]);

  const enable = useCallback(async () => {
    if (!supported) {
      if (isIOS() && !isStandalone()) return t_("iPhone par notifications ke liye pehle app ko Home Screen par lagao, phir wahan se khol kar on karo.");
      return t_("Is browser mein notifications nahi chal saktin.");
    }
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return t_("Notifications ki ijazat nahi mili. Phone ki settings se is app ke liye on karo.");
      const { publicKey } = await api('/push/key');
      const reg = await withTimeout(navigator.serviceWorker.ready, 8000);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
      setOn(true);
      return t_("Notifications on ho gayi");
    } catch (e) {
      return e.status ? e.message : t_("Notifications on nahi ho sakin. Net check karo aur dobara koshish karo.");
    } finally { setBusy(false); }
  }, [supported]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      if (Notification.permission !== 'granted') { setOn(false); return t_("Notifications band ho gayi"); }
      const reg = await withTimeout(navigator.serviceWorker.ready, 5000);
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
      setOn(false);
      return t_("Notifications band ho gayi");
    } finally { setBusy(false); }
  }, []);

  const test = useCallback(async () => {
    try { return (await api('/push/test', { method: 'POST' })).sent; } catch { return 0; }
  }, []);

  return { supported, on, busy, enable, disable, test };
}
