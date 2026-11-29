// Roshni / andhera (light / dark) aur zaban. Phone par yaad (LS). Theme foran badalta hai, zaban badalne par app dobara khulti hai.
import { LS } from './lib';

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
export const getTheme = () => LS.get('khata.theme', 'system');
export const isDark = () => document.documentElement.dataset.theme === 'dark';
export function applyTheme(t = getTheme()) {
  const dark = t === 'dark' || (t === 'system' && !!media?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  window.dispatchEvent(new Event('khata-theme'));
}
export function setTheme(t) { LS.set('khata.theme', t); applyTheme(t); }
media?.addEventListener?.('change', () => { if (getTheme() === 'system') applyTheme('system'); });

export const getLang = () => LS.get('khata.lang', 'ru');
export function setLang(l) { if (l === getLang()) return; LS.set('khata.lang', l); location.reload(); }
