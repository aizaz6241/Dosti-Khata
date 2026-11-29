// WhatsApp par bhejna: seedha us bande ke number par, aur aap chuno kaunsi app (WhatsApp / Business / clone)
import { LS } from './lib';

// 0300 1234567 / +92 300... / 0092... → 923001234567
export function normPhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = '92' + d.slice(1); // Pakistan: 03xx
  else if (/^3\d{9}$/.test(d)) d = '92' + d;
  return /^\d{8,15}$/.test(d) ? d : '';
}

export const isAndroid = () => /Android/i.test(navigator.userAgent || '');
export const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
export const WA_APPS = [
  { id: 'wa', pkg: 'com.whatsapp' },
  { id: 'wab', pkg: 'com.whatsapp.w4b' },
  { id: 'any' }, // phone khud poochega: clone / dual app / koi bhi jo WhatsApp khol sake
];
export const lastWaApp = () => LS.get('khata.waApp') || ''; // pichli dafa kaunsi app chuni thi

export function openWhatsApp({ phone, text, app = 'wa' }) {
  const p = normPhone(phone);
  const q = `${p ? `phone=${p}&` : ''}text=${encodeURIComponent(text || '')}`;
  const web = `https://wa.me/${p}?text=${encodeURIComponent(text || '')}`;
  LS.set('khata.waApp', app);
  if (isAndroid()) {
    const pkg = WA_APPS.find((a) => a.id === app)?.pkg;
    // App na ho to browser wala WhatsApp khule (fallback)
    location.href = pkg
      ? `intent://send/?${q}#Intent;scheme=whatsapp;package=${pkg};S.browser_fallback_url=${encodeURIComponent(web)};end`
      : `whatsapp://send/?${q}`;
    return;
  }
  if (isIOS() && app === 'wab') { location.href = `whatsapp-business://send/?${q}`; return; }
  window.open(web, '_blank');
}

// Phone ki contact list se ek banda (sirf Android Chrome deta hai)
export const canPickContact = () => typeof navigator !== 'undefined' && 'contacts' in navigator && typeof navigator.contacts?.select === 'function';
export async function pickContact() {
  const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
  if (!c) return null;
  const tels = (c.tel || []).map((t) => String(t).trim()).filter(Boolean);
  return { name: String(c.name?.[0] || '').trim().slice(0, 40), phone: (tels.find((t) => normPhone(t).startsWith('92')) || tels[0] || '').slice(0, 20), tels };
}
