// Teen zabanein: Roman Urdu (asal likhai = key), English, Urdu. Zaban badlo to page reload hota hai,
// is liye yahan ek hi dafa padhna kaafi hai (module ke constants bhi sahi zaban mein bante hain).

const read = () => { try { const v = JSON.parse(localStorage.getItem('khata.lang') || '"ru"'); return v === 'en' || v === 'ur' ? v : 'ru'; } catch { return 'ru'; } };
export const LANG = typeof localStorage === 'undefined' ? 'ru' : read();
// Sirf chuni hui zaban ki fehrist aati hai (Roman Urdu wale kuch download nahi karte)
const load = (l) => (l === 'en' ? import('./i18n/en.json') : import('./i18n/ur.json')).then((m) => m.default).catch(() => null);
let en = null, ur = null;
if (LANG === 'en') en = await load('en');
if (LANG === 'ur') [ur, en] = await Promise.all([load('ur'), load('en')]);
let dict = LANG === 'en' ? en : LANG === 'ur' ? ur : null;

const fill = (s, args) => (args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m)) : s);

export function t_(key, ...args) {
  const v = dict && Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key.split('|')[0]; // "Hafta|week": | ke baad sirf pehchan
  return fill(v, args);
}

// PDF mein Urdu font nahi: Urdu chuni ho to PDF English mein. Jo likhai pehle hi Urdu ban chuki (constants),
// us ko wapas English mein badlo.
let back = null;
export function pdfText(s) {
  if (LANG !== 'ur' || !ur || typeof s !== 'string' || !/[؀-ۿ]/.test(s)) return s;
  if (!back) {
    back = Object.entries(ur).filter(([, u]) => u.length > 1 && !/\{\d+\}/.test(u)).map(([k, u]) => [u, en?.[k] ?? k]).sort((a, b) => b[0].length - a[0].length);
  }
  let out = s;
  for (const [u, e] of back) if (out.includes(u)) out = out.split(u).join(e);
  return out.replace(/[،]/g, ',').replace(/[۔]/g, '.');
}
export function withPdfLang(fn) {
  if (LANG !== 'ur' || !en) return fn();
  const prev = dict; dict = en;
  const done = () => { dict = prev; };
  try { const r = fn(); if (r && typeof r.then === 'function') return r.finally(done); done(); return r; } catch (e) { done(); throw e; }
}
