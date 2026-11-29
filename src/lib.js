import { t_ } from './i18n.js';
import { useEffect, useState } from 'react';
import { Utensils, Coffee, ShoppingBasket, Fuel, Car, Receipt, Shirt, CircleDot, ArrowLeftRight, PartyPopper, Pill, Ticket, HandCoins, House, Scissors } from 'lucide-react';

const LS = {
  get: (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
export { LS };

// API ka version (/api/v1) aur app ka build number. Server kabhi bohat purani app ko "update karo" (426) bol sakta hai.
// Jab bhi API mein aisi tabdeeli ho jo purani app tor de, APP_BUILD barhao.
export const API = '/api/v1';
export const APP_BUILD = 2;
export const apiHeaders = (extra = {}) => ({ 'x-khata-token': LS.get('khata.token', ''), 'x-app-build': String(APP_BUILD), ...extra });
// 426: naya version lo (ek dafa reload, baar baar nahi)
export async function needUpdate() {
  try {
    if (sessionStorage.getItem('khata.updating')) return;
    sessionStorage.setItem('khata.updating', '1');
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update?.().catch(() => {});
  } catch {}
  location.reload();
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: apiHeaders({ 'Content-Type': 'application/json' }),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 426) needUpdate();
  if (!res.ok) {
    const err = new Error(data.error || t_("Internet check karein, phir dobara koshish karein."));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const rs = (n) => t_("Rs ") + Math.round(Number(n) || 0).toLocaleString('en-PK');
export const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-PK');

export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const thisMonth = () => today().slice(0, 7);
export const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// "15:45" -> "3:45 PM". Time na ho to likhne ka waqt (createdAt) use karo.
export const timeLabel = (e) => {
  let t = e.time;
  if (!t && e.createdAt) { const d = new Date(e.createdAt); t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }
  if (!t) return '';
  let [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
};

const MONTHS = [t_("January"), t_("February"), t_("March"), t_("April"), t_("May"), t_("June"), t_("July"), t_("August"), t_("September"), t_("October"), t_("November"), t_("December")];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const DAYS = [t_("Itwaar"), t_("Peer"), t_("Mangal"), t_("Budh"), t_("Jumeraat"), t_("Juma"), t_("Hafta")];

export const monthName = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
export const monthShort = (key) => {
  const [y, m] = key.split('-').map(Number);
  return key.slice(0, 4) === thisMonth().slice(0, 4) ? MONTHS[m - 1] : `${SHORT[m - 1]} ${String(y).slice(2)}`;
};
export const dayLabel = (day) => {
  const t = today();
  const y = new Date(Date.parse(t) - 86400000).toISOString().slice(0, 10);
  if (day === t) return t_("Aaj");
  if (day === y) return t_("Kal");
  const d = new Date(day + 'T00:00:00');
  return `${d.getDate()} ${SHORT[d.getMonth()]}, ${DAYS[d.getDay()]}`;
};
export const shortDay = (day) => {
  const d = new Date(day + 'T00:00:00');
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
};

export const CATEGORIES = [
  { id: 'khana', label: t_("Khana"), icon: Utensils },
  { id: 'chai', label: t_("Chai"), icon: Coffee },
  { id: 'sauda', label: t_("Sabzi / sauda"), icon: ShoppingBasket },
  { id: 'program', label: t_("Program"), icon: PartyPopper },
  { id: 'petrol', label: t_("Petrol"), icon: Fuel },
  { id: 'kiraya', label: t_("Safar"), icon: Car },
  { id: 'ghar', label: t_("Ghar / kamra"), icon: House },
  { id: 'bill', label: t_("Bill"), icon: Receipt },
  { id: 'salon', label: t_("Baal / salon"), icon: Scissors },
  { id: 'kapray', label: t_("Kapray"), icon: Shirt },
  { id: 'dawai', label: t_("Dawai"), icon: Pill },
  { id: 'ticket', label: t_("Ticket"), icon: Ticket },
  { id: 'other', label: t_("Kuch aur"), icon: CircleDot },
];
const SPECIAL = { payment: { id: 'payment', label: t_("Payment"), icon: ArrowLeftRight }, loan: { id: 'loan', label: t_("Qarz"), icon: HandCoins } };
export const catOf = (id) => CATEGORIES.find((c) => c.id === id) || SPECIAL[id] || CATEGORIES.at(-1);

export const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };

export const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// Screenshot ko chhota kar ke JPEG banao (taake jaldi upload ho)
export function compressImage(file, max = 1400, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t_("Ye image khul nahi saki."))); };
    img.src = url;
  });
}

// Database wali screenshot: login token URL mein nahi (logs / history mein na jaye). Header ke saath la kar blob banao.
export const fileUrl = (id) => `/api/files/${id}`;
export function useShotSrc(url) {
  const [src, setSrc] = useState(url && !url.startsWith('/api/files/') ? url : null);
  useEffect(() => {
    if (!url || !url.startsWith('/api/files/')) { setSrc(url || null); return undefined; }
    let dead = false, made = null;
    fetch(url, { headers: { 'x-khata-token': LS.get('khata.token', '') } })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => { if (b && !dead) { made = URL.createObjectURL(b); setSrc(made); } })
      .catch(() => {});
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [url]);
  return src;
}
export const shotUrl = (e) => e.fileUrl || (e.fileId ? fileUrl(e.fileId) : null);

// Har entry ko "mere" nazariye se samjhao: sirf doosre ka hissa
export function view(e, me, names) {
  const otherId = Object.keys(names).find((p) => p !== me);
  const other = names[otherId];
  if (e.type === 'loan') {
    const mine = e.from === me;
    return {
      mine,
      amount: e.amount,
      line: mine ? t_("Aap ne {0} ko qarz diya", other) : t_("{0} ne aap ko qarz diya", other),
    };
  }
  if (e.type === 'payment') {
    const mine = e.from === me;
    return {
      mine,
      amount: e.amount,
      line: mine ? t_("Aap ne {0} ko bheje", other) : t_("{0} ne aap ko bheje", other),
    };
  }
  const mine = e.paidBy === me;
  if (e.calc.owed <= 0) return { mine, amount: e.amount, line: t_("Aap ka apna kharcha"), personal: true };
  return {
    mine,
    amount: e.calc.owed,
    line: mine ? t_("Aap ne {0} ke liye diye", other) : t_("{0} ne aap ke liye diye", other),
  };
}
// Apna (sirf ek ka) kharcha sirf usi ko dikhe jis ne kiya
export const visible = (me) => (e) => e.type !== 'expense' || e.calc.owed > 0 || e.paidBy === me || e.createdBy === me;
