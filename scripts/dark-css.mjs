// styles.css se dark theme banao: halke (light) background / border dark ho jayen, gehre text roshan.
// Chalao: node scripts/dark-css.mjs  (styles.css badle to dobara chalao; nateeja src/dark.css commit hota hai)
import fs from 'node:fs';
import postcss from 'postcss';

const src = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const root = postcss.parse(src);
const hexRe = /#([0-9a-f]{3}|[0-9a-f]{6})\b/gi;
const toRgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const toHsl = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s, l];
};
const hsl = (h, s, l) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
const BG = /^(--kc-bg|background|background-color|background-image|border|border-(top|bottom|left|right)|border-color|outline|outline-color|fill|stroke|text-decoration-color|--c|--kc-bg|--ib-bg)$/;
function mapBg(hex) {
  const [h, s, l] = toHsl(toRgb(hex));
  if (l >= 0.97 && s < 0.2) return 'var(--surface)';
  if (l > 0.8) return hsl(h, Math.min(s, 0.42), 0.15 + (1 - l) * 0.55); // halka rang -> gehra, rang (hue) wohi
  if (l > 0.6 && s < 0.6) return hsl(h, Math.min(s, 0.3), 0.3); // border jaise beech ke rang
  return null;
}
function mapText(hex) {
  const [h, s, l] = toHsl(toRgb(hex));
  if (l < 0.3) return hsl(h, Math.min(s, 0.25), 0.88 - l * 0.4); // gehra text -> roshan
  if (l < 0.55) return hsl(h, Math.min(1, s * 0.95), Math.max(l + 0.2, 0.64)); // rangeen text thora roshan
  return null;
}
const out = [];
const scope = (sel) => sel.split(',').map((x) => {
  x = x.trim();
  if (x.startsWith(':root')) return x.replace(':root', ':root[data-theme="dark"]');
  if (x.startsWith('html')) return x.replace('html', 'html[data-theme="dark"]');
  return `:root[data-theme="dark"] ${x}`;
}).join(', ');
root.walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
  // Gehre (dark) hero / cards pehle se dark hain: un ke andar ke halke rang (safed text, rangeen nishan) wohi rahein
  if (/hero|tz-|tarazu|acc-sum|mm-week|mm-mini|mm-tops|mm-chg|mm-k\b|acc-split|worth-pills|quick4|mm-title|avatar|who-av|inst-badge|btn\.primary|\.tab\b|\.plus|fab|lock-|soon-badge/.test(rule.selector)) return;
  const decls = [];
  rule.walkDecls((d) => {
    if (d.prop.startsWith('--') && !/^--(kc-bg|ib-bg|c-bg)$/.test(d.prop)) return; // variables neeche alag (sirf halke rang wale yahan)
    const isText = d.prop === 'color' || d.prop === 'caret-color';
    const isBg = BG.test(d.prop) || d.prop === 'box-shadow';
    if (!isText && !isBg) return;
    let changed = false;
    let v = d.value.replace(hexRe, (m) => { const r = isText ? mapText(m) : d.prop === 'box-shadow' ? null : mapBg(m); if (r) { changed = true; return r; } return m; });
    if (isBg && /^(background|background-color)$/.test(d.prop) && /\bwhite\b/.test(v) && !/gradient/.test(v)) { v = v.replace(/\bwhite\b/g, 'var(--surface)'); changed = true; }
    // Shisha jaisi safed parat (tab bar, mode switch): gehri parat
    if (isBg && /^(background|background-color)$/.test(d.prop)) v = v.replace(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*(0?\.\d+|1)\s*\)/g, (m, a) => { if (Number(a) < 0.5) return m; changed = true; return `rgba(24, 31, 29, ${a})`; });
    if (changed) decls.push(`${d.prop}: ${v}${d.important ? ' !important' : ''}`);
  });
  if (!decls.length) return;
  const css = `${scope(rule.selector)} { ${decls.join('; ')}; }`;
  out.push(rule.parent?.type === 'atrule' ? `@${rule.parent.name} ${rule.parent.params} { ${css} }` : css);
});

const vars = `/* Dark theme: scripts/dark-css.mjs ne banaya. Haath se mat badlo, styles.css badal kar dobara chalao. */
:root[data-theme="dark"] { color-scheme: dark; --paper: #0E1412; --surface: #182120; --ink: #E6EEEA; --muted: #92A29B; --line: #2A3532; --pine: #1F7A62; --pine-2: #5CC6A2; --mint: #1C3B33; --ok: #3CCB8C; --due: #FF7B70; --part: #F0B35B; --aizaz: #8C9BFF; --abdullah: #F2B23E; }
:root[data-theme="dark"] body[data-mode="mera"] { --pine: #3D4BC7; --pine-2: #9AA6FF; --mint: #232A55; --paper: #0D1018; --surface: #171B27; --line: #262C3D; }
:root[data-theme="dark"] body { background: var(--paper); }
`;
// Haath se: jahan khud-ba-khud badla rang theek nahi baitha
const extra = `
:root[data-theme="dark"] .chip.ghost.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
:root[data-theme="dark"] .hero .btn.light { background: rgba(255, 255, 255, 0.94); color: #0F3D33; }
:root[data-theme="dark"] .install-card { color: var(--pine-2); }
:root[data-theme="dark"] .install-card.notify { background: #1E2550; color: #AEB8FF; }
:root[data-theme="dark"] .p-remind { background: #12302A; border-color: #1E4A3E; color: #9BE7C6; }
:root[data-theme="dark"] .p-remind small { color: #7FBFA8; }
:root[data-theme="dark"] .lg-lend .p-dot, :root[data-theme="dark"] .p-actions .lg-lend span { background: #1F2550; color: #AEB8FF; }
:root[data-theme="dark"] .lg-back .p-dot, :root[data-theme="dark"] .p-actions .lg-back span { background: #143A2A; color: #6EE7A8; }
:root[data-theme="dark"] .lg-borrow .p-dot, :root[data-theme="dark"] .p-actions .lg-borrow span { background: #3D2614; color: #FDBA74; }
:root[data-theme="dark"] .lg-paid .p-dot, :root[data-theme="dark"] .p-actions .lg-paid span { background: #123537; color: #67E8F9; }
:root[data-theme="dark"] .lg-lend .p-side b { color: #AEB8FF; } :root[data-theme="dark"] .lg-back .p-side b { color: #6EE7A8; } :root[data-theme="dark"] .lg-borrow .p-side b { color: #FDBA74; } :root[data-theme="dark"] .lg-paid .p-side b { color: #67E8F9; }
:root[data-theme="dark"] .p-tag { background: #1E293B; color: #94A3B8; }
:root[data-theme="dark"] .wa-app small { background: #163A30; color: #7FE0BE; }
:root[data-theme="dark"] .dev-count { background: linear-gradient(135deg, #1B1F3D, #171B27); border-color: #2A3060; }
:root[data-theme="dark"] .dev-count b { color: #B8C0FF; }
:root[data-theme="dark"] .dev-ic, :root[data-theme="dark"] .dev-cur { background: #1F2550; color: #AEB8FF; }
:root[data-theme="dark"] .dev-dots i { background: #2A3060; } :root[data-theme="dark"] .dev-dots i.on { background: #7C8AFF; }
:root[data-theme="dark"] .dev-app { background: #163A30; color: #7FE0BE; }
:root[data-theme="dark"] .dev-events li { border-left-color: #7C8AFF; }
:root[data-theme="dark"] .mm-link { background: linear-gradient(135deg, #1E1B3A, #171B27); border-color: #2E2A55; }
:root[data-theme="dark"] .src-badge.kh { color: #7FE0BE; background: #163A30; }
:root[data-theme="dark"] .share-row .entry-icon.m-share { background: #163A30; color: #7FE0BE; }
:root[data-theme="dark"] .share-sum { background: linear-gradient(135deg, #14302A, #171B27); border-color: #24443B; }
:root[data-theme="dark"] .share-sum .ss-top { color: #7FE0BE; }
`;
fs.writeFileSync(new URL('../src/dark.css', import.meta.url), vars + out.join('\n') + '\n' + extra);
console.log('dark.css:', out.length, 'rules');
