// Dosti: sab doston ke khate ek jagah. Upar kul lene/dene, phir requests, phir har dost.
import { t_ } from '../i18n.js';
import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { UserPlus, Check, X, Clock, Users, Search, Pin, EyeOff, ChevronDown, Undo2 } from 'lucide-react';
import { rs, catOf } from '../lib';

// WhatsApp jaisa waqt: aaj 3:45 PM, Kal, Peer, 12 Nov
function whenLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  const now = new Date(); const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 864e5);
  if (diff <= 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (diff === 1) return t_("Kal");
  if (diff < 7) return [t_("Itwaar"), t_("Peer"), t_("Mangal"), t_("Budh"), t_("Jumeraat"), t_("Juma"), t_("Hafta")][d.getDay()];
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
// Aakhri harkat ka chhota khulasa: "Abdullah: Khana Rs 500"
function preview(k, me) {
  const a = k.lastAct; if (!a) return '';
  const s = a.after || a.before || {};
  const who = a.by === me ? t_("Aap") : k.type === 'group' ? (k.people?.find((p) => p.id === a.by)?.name || t_("Koi")) : k.name;
  const what = s.note || (s.type === 'expense' ? catOf(s.category).label : s.type === 'loan' ? t_("Qarz") : t_("Paise bheje"));
  const verb = { update: t_(" (badla)"), delete: t_(" (hataya)"), confirm: t_(" (mil gaye ✓)") }[a.action] || '';
  return `${who}: ${what}${s.amount ? ' ' + rs(s.amount) : ''}${verb}`;
}

const PALETTE = ['#3D52D5', '#D4931A', '#0F8A6E', '#C2410C', '#7C3AED', '#DB2777', '#0891B2', '#4D7C0F'];
const FIXED = { aizaz: '#3D52D5', abdullah: '#D4931A' };
export function colorOf(id) {
  if (!id) return '#5B6B66';
  if (FIXED[id]) return FIXED[id];
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export default function KhataList({ list: unsorted, me, requests, busy, onOpen, onAdd, onAccept, onReject, onCancel, pins = [], onMenu, hidden = [], onUnhide }) {
  const [showHidden, setShowHidden] = useState(false);
  const [q, setQ] = useState('');
  const ql = q.trim().toLowerCase();
  // Pin kiye hue khate sab se upar (jis tarteeb mein pin kiye), baqi taaza kaam ke hisaab se
  const all = useMemo(() => {
    const pi = (id) => { const i = pins.indexOf(id); return i < 0 ? Infinity : i; };
    return [...unsorted].map((k) => ({ ...k, pinned: pins.includes(k.id) })).sort((a, b) => pi(a.id) - pi(b.id));
  }, [unsorted, pins]);
  // Dabaye rakho (WhatsApp ki tarah) to pin / unpin
  const press = useRef({ t: 0, fired: false, x: 0, y: 0 });
  const longPress = (id) => ({
    onPointerDown: (e) => { press.current.fired = false; press.current.x = e.clientX; press.current.y = e.clientY; clearTimeout(press.current.t); press.current.t = setTimeout(() => { press.current.fired = true; onMenu?.(id); }, 500); },
    onPointerMove: (e) => { if (Math.abs(e.clientX - press.current.x) + Math.abs(e.clientY - press.current.y) > 10) clearTimeout(press.current.t); },
    onPointerUp: () => clearTimeout(press.current.t),
    onPointerLeave: () => clearTimeout(press.current.t),
    onContextMenu: (e) => { e.preventDefault(); if (!press.current.fired) { clearTimeout(press.current.t); press.current.fired = true; onMenu?.(id); } },
  });
  const list = ql ? all.filter((k) => [k.name, k.other?.username, k.other?.name].some((x) => String(x || '').toLowerCase().includes(ql))) : all;
  const lene = all.reduce((s, k) => s + k.lene, 0);
  const dene = all.reduce((s, k) => s + k.dene, 0);
  const incoming = requests?.incoming || [];
  const outgoing = requests?.outgoing || [];

  return (
    <div className="screen">
      <header className="page-head row">
        <div><h1>{t_("Khate")}</h1><p className="muted">{t_("Doston ke saath saanjha hisaab")}</p></div>
        <button className="btn ghost small-g" onClick={onAdd}><UserPlus size={16} />{' '}{t_("Dost")}</button>
      </header>

      <section className="kl-sum">
        <div className="kl-tile in"><small>{t_("Lene hain")}</small><b>{rs(lene)}</b></div>
        <div className="kl-tile out"><small>{t_("Dene hain")}</small><b>{rs(dene)}</b></div>
      </section>

      {incoming.map((r) => (
        <motion.div key={r.id} className="confirm-card kl-req" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          {r.group ? (
            <div>
              <strong>{r.from.name}{' '}{t_("ne aap ko \"")}{r.group.name}{t_("\" group mein bulaya")}</strong>
              <span>{r.group.count}{' '}{t_("log. Qabool karo to group ka hisaab nazar aayega.")}</span>
            </div>
          ) : (
            <div>
              <strong>{r.from.name}{' '}{t_("khata shuru karna chahta hai")}</strong>
              <span>@{r.from.username}{t_(". Qabool karo to dono ko ek jaisa hisaab nazar aayega.")}</span>
            </div>
          )}
          <button className="btn small ok" disabled={busy} onClick={() => onAccept(r.id)}><Check size={15} />{' '}{t_("Qabool")}</button>
          <button className="btn small ghost-s" disabled={busy} onClick={() => onReject(r.id)}><X size={15} />{' '}{t_("Nahi")}</button>
        </motion.div>
      ))}

      {all.length > 5 && (
        <label className="search kl-search">
          <Search size={19} className="s-icon" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t_("Dost ya group dhoondo...")} />
          {q && <button className="icon-btn s-clear" onClick={() => setQ('')} aria-label={t_("Saaf karo")}><X size={17} /></button>}
        </label>
      )}
      {ql && list.length === 0 ? <div className="empty"><p>"{q}{t_("\" naam ka koi khata nahi.")}</p></div> : all.length === 0 ? (
        <div className="empty kl-empty">
          <span className="kl-empty-ic"><Users size={28} /></span>
          <p><b>{t_("Abhi koi khata nahi.")}</b><br />{t_("Dost ka QR scan karo, uska username likho, WhatsApp par link bhejo, ya group banao.")}</p>
          <button className="btn primary" onClick={onAdd}><UserPlus size={18} />{' '}{t_("Dost jodo")}</button>
        </div>
      ) : (
        <div className="entries kl-list">
          {list.map((k, i) => {
            const net = Math.round((k.lene - k.dene) * 100) / 100;
            const inn = net > 0, out = net < 0;
            const group = k.type === 'group';
            return (
              <motion.button key={k.id} layout="position" className={'entry kl-row' + (k.unread > 0 ? ' unread' : '') + (k.pinned ? ' pinned' : '')} onClick={() => { if (press.current.fired) { press.current.fired = false; return; } onOpen(k.id); }} {...longPress(k)} whileTap={{ scale: 0.985 }}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}>
                <span className={'who-av sm' + (group ? ' grp' : '')} style={{ '--c': k.color }}>{group ? <Users size={18} /> : k.name[0]}</span>
                <span className="entry-main">
                  <span className="kl-top"><span className="entry-title">{k.name}</span>{k.pinned && <Pin size={13} className="kl-pin" aria-label={t_("Pin")} />}<small className="kl-when">{whenLabel(k.lastAct?.at || k.last)}</small></span>
                  <span className="kl-bottom">
                    <span className="entry-sub">
                      <b className={'kl-bal' + (inn ? ' in' : out ? ' out' : '')}>{net ? (inn ? t_("{0} lene", rs(Math.abs(net))) : t_("{0} dene", rs(Math.abs(net)))) : t_("Barabar")}</b>
                      {' · '}{k.pending?.length ? t_("{0} darkhwast · ", k.pending.length) : ''}{preview(k, me) || (group ? t_("Group · {0} log", k.members.length) : k.other.username ? '@' + k.other.username : '')}
                    </span>
                    {k.unread > 0 && <motion.em className="kl-badge" initial={{ scale: 0 }} animate={{ scale: 1 }}>{k.unread > 99 ? '99+' : k.unread}</motion.em>}
                    {!k.unread && k.pending?.length > 0 && <em className="kl-badge soft">{k.pending.length}</em>}
                  </span>
                </span>
              </motion.button>
            );
          })}
          {all.length > 1 && !ql && <p className="kl-hint"><Pin size={12} />{' '}{t_("Khate ko dabaye rakho: pin karo ya hatao")}</p>}
        </div>
      )}

      {hidden.length > 0 && !ql && (
        <div className="kl-hidden">
          <button className="kl-hidden-btn" onClick={() => setShowHidden((v) => !v)}><EyeOff size={15} />{' '}{t_("Hataye hue khate ({0})", hidden.length)}<ChevronDown size={15} className={showHidden ? 'up' : ''} /></button>
          {showHidden && (
            <div className="entries">
              {hidden.map((k) => (
                <div key={k.id} className="entry kl-row kl-hid">
                  <span className={'who-av sm' + (k.type === 'group' ? ' grp' : '')} style={{ '--c': '#9AA9A3' }}>{k.type === 'group' ? <Users size={18} /> : k.name[0]}</span>
                  <span className="entry-main"><span className="entry-title">{k.name}</span><span className="entry-sub">{t_("Barabar")}</span></span>
                  <button className="btn ghost sm" onClick={() => onUnhide?.(k.id)}><Undo2 size={15} />{' '}{t_("Wapas lao")}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {outgoing.length > 0 && (
        <>
          <p className="kl-label">{t_("Bheji hui requests")}</p>
          <div className="entries">
            {outgoing.map((r) => (
              <div key={r.id} className="entry kl-row">
                <span className="who-av sm" style={{ '--c': '#9AA9A3' }}>{r.to.name[0]}</span>
                <span className="entry-main">
                  <span className="entry-title">{r.to.name}</span>
                  <span className="entry-sub"><Clock size={12} /> @{r.to.username}{' '}{t_("ke jawab ka intezar")}</span>
                </span>
                <button className="btn small ghost-s" disabled={busy} onClick={() => onCancel(r.id)}>{t_("Wapas lo")}</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
