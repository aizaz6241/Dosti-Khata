// Dosti: sab doston ke khate ek jagah. Upar kul lene/dene, phir requests, phir har dost.
import { motion } from 'framer-motion';
import { ChevronRight, UserPlus, Check, X, Clock, Users } from 'lucide-react';
import { rs } from '../lib';

const PALETTE = ['#3D52D5', '#D4931A', '#0F8A6E', '#C2410C', '#7C3AED', '#DB2777', '#0891B2', '#4D7C0F'];
const FIXED = { aizaz: '#3D52D5', abdullah: '#D4931A' };
export function colorOf(id) {
  if (!id) return '#5B6B66';
  if (FIXED[id]) return FIXED[id];
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export default function KhataList({ list, me, requests, busy, onOpen, onAdd, onAccept, onReject, onCancel }) {
  const lene = list.reduce((s, k) => s + k.lene, 0);
  const dene = list.reduce((s, k) => s + k.dene, 0);
  const incoming = requests?.incoming || [];
  const outgoing = requests?.outgoing || [];

  return (
    <div className="screen">
      <header className="page-head row">
        <div><h1>Khate</h1><p className="muted">Doston ke saath saanjha hisaab</p></div>
        <button className="btn ghost small-g" onClick={onAdd}><UserPlus size={16} /> Dost</button>
      </header>

      <section className="kl-sum">
        <div className="kl-tile in"><small>Lene hain</small><b>{rs(lene)}</b></div>
        <div className="kl-tile out"><small>Dene hain</small><b>{rs(dene)}</b></div>
      </section>

      {incoming.map((r) => (
        <motion.div key={r.id} className="confirm-card kl-req" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          {r.group ? (
            <div>
              <strong>{r.from.name} ne aap ko "{r.group.name}" group mein bulaya</strong>
              <span>{r.group.count} log. Qabool karo to group ka hisaab nazar aayega.</span>
            </div>
          ) : (
            <div>
              <strong>{r.from.name} khata shuru karna chahta hai</strong>
              <span>@{r.from.username}. Qabool karo to dono ko ek jaisa hisaab nazar aayega.</span>
            </div>
          )}
          <button className="btn small ok" disabled={busy} onClick={() => onAccept(r.id)}><Check size={15} /> Qabool</button>
          <button className="btn small ghost-s" disabled={busy} onClick={() => onReject(r.id)}><X size={15} /> Nahi</button>
        </motion.div>
      ))}

      {list.length === 0 ? (
        <div className="empty kl-empty">
          <span className="kl-empty-ic"><Users size={28} /></span>
          <p><b>Abhi koi khata nahi.</b><br />Dost ka QR scan karo, uska username likho, WhatsApp par link bhejo, ya group banao.</p>
          <button className="btn primary" onClick={onAdd}><UserPlus size={18} /> Dost jodo</button>
        </div>
      ) : (
        <div className="entries kl-list">
          {list.map((k, i) => {
            const net = Math.round((k.lene - k.dene) * 100) / 100;
            const inn = net > 0, out = net < 0;
            const group = k.type === 'group';
            return (
              <motion.button key={k.id} className="entry kl-row" onClick={() => onOpen(k.id)} whileTap={{ scale: 0.985 }}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}>
                <span className={'who-av sm' + (group ? ' grp' : '')} style={{ '--c': k.color }}>{group ? <Users size={18} /> : k.name[0]}{(k.unread > 0 || k.pending?.length > 0) && <i className="kl-dot" />}</span>
                <span className="entry-main">
                  <span className="entry-title">{k.name}</span>
                  <span className="entry-sub">{group ? `Group · ${k.members.length} log` : k.other.username ? '@' + k.other.username : ''}{k.pending?.length ? ` · ${k.pending.length} darkhwast` : ''}{k.unread > 0 ? ` · ${k.unread} naye` : ''}</span>
                </span>
                <span className={'kl-amt' + (inn ? ' in' : out ? ' out' : '')}>
                  <b>{net ? rs(Math.abs(net)) : 'Barabar'}</b>
                  {net !== 0 && <small>{inn ? 'lene hain' : 'dene hain'}</small>}
                </span>
                <ChevronRight size={18} className="muted-i" />
              </motion.button>
            );
          })}
        </div>
      )}

      {outgoing.length > 0 && (
        <>
          <p className="kl-label">Bheji hui requests</p>
          <div className="entries">
            {outgoing.map((r) => (
              <div key={r.id} className="entry kl-row">
                <span className="who-av sm" style={{ '--c': '#9AA9A3' }}>{r.to.name[0]}</span>
                <span className="entry-main">
                  <span className="entry-title">{r.to.name}</span>
                  <span className="entry-sub"><Clock size={12} /> @{r.to.username} ke jawab ka intezar</span>
                </span>
                <button className="btn small ghost-s" disabled={busy} onClick={() => onCancel(r.id)}>Wapas lo</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
