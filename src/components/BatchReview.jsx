// AI ne kai entries banayi: pehle list dekho, theek karo, phir sab ek saath save
import { t_ } from '../i18n.js';
import { motion } from 'framer-motion';
import { Sparkles, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { catOf, num, rs } from '../lib';

export function itemOk(f) {
  if (!f) return false;
  const payer = f.type === 'expense' ? f.paidBy : f.from;
  return !!payer && Number(f.amount) > 0;
}

function shareLine(f, me, otherId, names) {
  const other = names[otherId];
  const amt = Number(f.amount) || 0;
  if (f.type !== 'expense') {
    const verb = f.type === 'loan' ? t_("qarz diya") : 'bheje';
    return f.from === me ? t_("Aap ne {0} ko {1} {2}", other, rs(amt), verb) : f.from ? t_("{0} ne aap ko {1} {2}", other, rs(amt), verb) : t_("Kis ne diye? chuno");
  }
  if (!f.paidBy) return t_("Kis ne diye? chuno");
  const owed = f.split === 'half' ? amt / 2 : f.split === 'full' ? amt : f.split === 'self' ? 0 : Number(f.owed) || 0;
  if (owed <= 0) return t_("{0} ka apna kharcha", f.paidBy === me ? 'Aap' : other);
  return f.paidBy === me ? t_("{0} ne aap ko {1} dene", other, rs(owed)) : t_("Aap ne {0} ko {1} dene", other, rs(owed));
}

export default function BatchReview({ items, transcript, me, otherId, names, colors, onEdit, onRemove, onSaveAll }) {
  const good = items.filter((i) => itemOk(i.form));
  const total = good.reduce((a, i) => a + (Number(i.form.amount) || 0), 0);
  return (
    <div className="batch">
      <div className="ai-banner">
        <p className="ai-head"><Sparkles size={15} />{' '}{t_("AI ne")}{' '}{items.length}{' '}{t_("entries banayi hain. Dekh kar save karo.")}</p>
        <p className="ai-said">{t_("Aap ne kaha:")}{' '}<q>{transcript}</q></p>
      </div>

      <div className="batch-list">
        {items.map((it, i) => {
          const f = it.form;
          const cat = catOf(f.type === 'expense' ? f.category : f.type);
          const Icon = cat.icon;
          const ok = itemOk(f);
          const who = f.type === 'expense' ? f.paidBy : f.from;
          return (
            <motion.div key={it.id} layout className={'batch-item' + (ok ? '' : ' bad')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }}>
              <span className="entry-icon" style={{ '--c': colors[who] || '#9AA39F' }}><Icon size={19} /></span>
              <div className="bi-main">
                <p className="bi-title">{f.note || cat.label} <small>{cat.label}</small></p>
                <p className="bi-sum">{f.parts?.length > 1 ? `${f.parts.map(num).join(' + ')} = ` : ''}<b>{f.amount ? rs(f.amount) : t_("Raqam?")}</b></p>
                <p className="bi-share">{shareLine(f, me, otherId, names)}</p>
                {!ok && <p className="bi-warn"><AlertTriangle size={13} /> {it.missing?.includes('amount') ? t_("Raqam samajh nahi aayi") : t_("Kis ne diye, bataya nahi")}{t_(": badlo dabao")}</p>}
                {ok && it.assumed?.length > 0 && <p className="bi-check">{t_("Andaza lagaya: check kar lo")}</p>}
              </div>
              <div className="bi-actions">
                <button className="icon-btn" onClick={() => onEdit(i)} aria-label={t_("Badlo")}><Pencil size={17} /></button>
                <button className="icon-btn danger" onClick={() => onRemove(i)} aria-label={t_("Hatao")}><Trash2 size={17} /></button>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="batch-foot">
        <p>{good.length}{' '}{t_("entries, kul")}{' '}{rs(total)}</p>
        <button className="btn primary wide" disabled={!items.length || good.length !== items.length} onClick={onSaveAll}>
          {good.length !== items.length ? t_("Pehle laal wali entry theek karo") : t_("Sab {0} save karo", items.length)}
        </button>
      </div>
    </div>
  );
}
