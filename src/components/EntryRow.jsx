import { t_ } from '../i18n.js';
import { motion } from 'framer-motion';
import { Check, Paperclip, CloudUpload, BadgeCheck } from 'lucide-react';
import { cap, catOf, num, rs, timeLabel, view } from '../lib';

export function StatusPill({ e }) {
  const c = e.calc;
  if (c.status === 'personal') return <span className="pill mute">{t_("Apna kharcha")}</span>;
  if (e.type === 'expense' || e.type === 'loan') {
    if (c.status === 'clear') return <span className="pill ok"><Check size={13} strokeWidth={3} />{' '}{t_("Clear")}</span>;
    if (c.status === 'partial') return <span className="pill part">{t_("{0} baqi", rs(c.left))}</span>;
    return <span className="pill due">{t_("Baqi")}</span>;
  }
  if (c.status === 'used') return <span className="pill ok"><Check size={13} strokeWidth={3} />{' '}{t_("Lag gaye")}</span>;
  return <span className="pill adv">{t_("{0} advance", rs(c.left))}</span>;
}

export default function EntryRow({ e, me, names, colors, onOpen, index = 0, isNew }) {
  const needsMe = e.type !== 'expense' && !e.confirmedAt && e.to === me;
  const isPay = e.type !== 'expense';
  const cat = catOf(isPay ? e.type : e.category);
  const Icon = cat.icon;
  const v = view(e, me, names);
  const who = isPay ? e.from : e.paidBy;
  const title = cap(e.note) || cat.label;

  return (
    <motion.button
      layout
      className={'entry' + (isPay ? ' is-pay' : '') + (v.personal ? ' is-personal' : '') + (isNew ? ' is-new' : '')}
      onClick={() => onOpen(e)}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.025 }}
    >
      <span className="entry-icon" style={{ '--c': colors[who] }}>
        <Icon size={19} />
      </span>
      <span className="entry-main">
        <span className="entry-title">{title}{(e.fileId || e.fileUrl) && <Paperclip size={13} className="clip" aria-label={t_("Screenshot laga hai")} />}{e.pending && <CloudUpload size={14} className="clip pending" aria-label={t_("Abhi sync honi hai")} />}{e.type !== 'expense' && e.confirmedAt && <BadgeCheck size={15} className="clip ok" aria-label={t_("Mil gaye, tasdeeq shuda")} />}{needsMe && <span className="edited-tag ask">{t_("tasdeeq karo")}</span>}{e.edits?.length > 0 && <span className="edited-tag">{t_("badli gayi")}</span>}</span>
        <span className="entry-sub"><span className="entry-time">{timeLabel(e)}</span>{v.line}</span>
      </span>
      <span className="entry-side">
        <span className={'entry-amt ' + (v.mine ? 'mine' : 'theirs')}>{num(v.amount)}</span>
        <StatusPill e={e} />
      </span>
    </motion.button>
  );
}
