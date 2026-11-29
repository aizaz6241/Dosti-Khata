import { t_ } from '../i18n.js';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Pencil, Lock, BadgeCheck, Hourglass } from 'lucide-react';
import { cap, catOf, dayLabel, shotUrl, useShotSrc, rs, timeLabel, view } from '../lib';
import { StatusPill } from './EntryRow';
import { changeLines, ChangeList } from './Activity';

const whenAt = (iso) => {
  const d = new Date(iso);
  const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${dayLabel(day)}, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};

export default function EntryDetail({ e, me, byId, names, colors, onEdit, onOpen, onConfirm, extra }) {
  const [zoom, setZoom] = useState(false);
  const c = e.calc;
  const isPay = e.type === 'payment';
  const isLoan = e.type === 'loan';
  const cat = catOf(e.type === 'expense' ? e.category : e.type);
  const shot = useShotSrc(shotUrl(e));
  const Icon = cat.icon;
  const v = view(e, me, names);
  const otherId = Object.keys(names).find((p) => p !== me);
  const linkTitle = (x) => (x ? cap(x.note) || (x.type === 'payment' ? t_("Payment") : catOf(x.category).label) : t_("Entry"));
  const links = isPay ? c.cleared : isLoan ? [...c.cleared, ...c.settledBy] : c.settledBy;
  const canEdit = !e.createdBy || e.createdBy === me;

  return (
    <div className="detail">
      <div className="detail-top">
        <span className="entry-icon big" style={{ '--c': colors[e.type === 'expense' ? e.paidBy : e.from] }}><Icon size={24} /></span>
        <div>
          <p className="detail-amt">{rs(v.amount)}</p>
          <p className="detail-title">{cap(e.note) || cat.label}</p>
          <p className="detail-date">{dayLabel(e.date)}, {timeLabel(e)}</p>
        </div>
      </div>

      {e.edits?.length > 0 && (() => {
        const first = e.edits[0].changes.find((c) => c.f === 'share');
        const last = [...e.edits].reverse().find((a) => a.changes.some((c) => c.f === 'share'));
        const lc = last?.changes.find((c) => c.f === 'share');
        return (
          <p className="edited-banner">
            <Pencil size={14} />{' '}{t_("Ye entry")}{' '}{e.edits.length}{' '}{t_("dafa badli gayi")}{first && lc ? t_(". Pehle {0} thi, ab {1} hai", rs(first.from), rs(lc.to)) : ''}.
          </p>
        );
      })()}

      <dl className="facts">
        <div><dt>{t_("Kya hua")}</dt><dd>{v.line}</dd></div>
        {e.parts?.length > 1 && (e.createdBy === me || e.paidBy === me) && <div><dt>{t_("Hisaab")}</dt><dd>{e.parts.map((x) => Math.round(x).toLocaleString('en-PK')).join(' + ')} = {rs(e.amount)}</dd></div>}
        {isPay ? (
          <>
            <div><dt>{t_("Purane hisaab mein lage")}</dt><dd>{rs(c.owed - c.left)}</dd></div>
            {c.left > 0 && <div><dt>{t_("Advance")}</dt><dd>{rs(c.left)} {e.to === me ? 'aap' : names[e.to]}{' '}{t_("ke paas")}</dd></div>}
          </>
        ) : v.personal ? (
          <div><dt>{t_("Hisaab par asar")}</dt><dd>{t_("Koi nahi")}</dd></div>
        ) : (
          <div><dt>{isLoan ? t_("Qarz abhi baqi") : t_("Abhi baqi")}</dt><dd>{rs(c.left)}</dd></div>
        )}
        <div><dt>{t_("Haalat")}</dt><dd><StatusPill e={e} /></dd></div>
        {e.createdBy && <div><dt>{t_("Likha")}</dt><dd>{e.createdBy === me ? t_("Aap ne") : t_("{0} ne", names[e.createdBy])}</dd></div>}
      </dl>

      {e.type !== 'expense' && (
        e.confirmedAt ? (
          <p className="confirm-done"><BadgeCheck size={18} /> {e.confirmedBy === me ? t_("Aap") : names[e.confirmedBy]}{' '}{t_("ne tasdeeq ki ke")}{' '}{e.type === 'loan' ? 'qarz' : 'paise'}{' '}{t_("mil gaye")}<small>{whenAt(e.confirmedAt)}</small></p>
        ) : e.to === me ? (
          <button className="btn confirm wide" onClick={() => onConfirm(e)}><BadgeCheck size={19} />{' '}{t_("Haan,")}{' '}{rs(e.amount)}{' '}{t_("mil gaye")}</button>
        ) : (
          <p className="confirm-wait"><Hourglass size={16} /> {names[e.to]}{' '}{t_("ki tasdeeq baqi hai ke")}{' '}{e.type === 'loan' ? 'qarz' : 'paise'}{' '}{t_("mil gaye")}</p>
        )
      )}

      {shot && (
        <section className="shot">
          <h3>{isLoan ? t_("Qarz ka screenshot") : t_("Payment ka screenshot")}</h3>
          <button className="shot-thumb" onClick={() => setZoom(true)} aria-label={t_("Screenshot bara karo")}>
            <img src={shot} alt={t_("Screenshot")} loading="lazy" />
          </button>
        </section>
      )}

      {links.length > 0 && (
        <section className="links">
          <h3>{isPay ? t_("Is payment se ye clear hue") : isLoan ? t_("Hisaab mein kahan laga") : t_("Ye kis se clear hua")}</h3>
          {links.map((l) => {
            const x = byId[l.id];
            const how = isPay || isLoan ? '' : x?.type === 'payment' ? t_(", payment se") : x?.type === 'loan' ? t_(", qarz se adjust") : t_(", doosre kharche se adjust");
            return (
              <button key={l.id} className="link-row" onClick={() => x && onOpen(x)}>
                <span>{linkTitle(x)}<small>{x ? `${dayLabel(x.date)}, ${timeLabel(x)}${how}` : ''}</small></span>
                <b>{rs(l.amount)}</b>
              </button>
            );
          })}
        </section>
      )}

      {e.history?.length > 0 && (
        <section className="history">
          <h3>{t_("Is entry ki history")}</h3>
          <ol>
            {[...e.history].reverse().map((a) => (
              <li key={a._id}>
                <span className="h-dot" style={{ '--c': colors[a.by] }} />
                <div>
                  <p><span><b>{a.by === me ? t_("Aap") : names[a.by]}</b>{' '}{t_("ne")}{' '}{{ create: t_("likhi"), update: t_("badli"), confirm: t_("tasdeeq ki: mil gaye ✓") }[a.action] || t_("badli")}</span><small>{whenAt(a.at)}</small></p>
                  {a.action === 'update' && <ChangeList lines={changeLines(a, me, names)} />}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {extra}
      {canEdit ? (
        <button className="btn ghost wide" onClick={onEdit}><Pencil size={16} />{' '}{t_("Entry badlo")}</button>
      ) : (
        <p className="locked-note"><Lock size={14} />{' '}{t_("Ye entry")}{' '}{names[otherId]}{' '}{t_("ne likhi hai, sirf wohi badal sakta hai.")}</p>
      )}

      {createPortal(<AnimatePresence>
        {zoom && (
          <motion.div className="viewer" onClick={() => setZoom(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.img src={shot} alt={t_("Screenshot")} initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.92 }} />
            <span>{t_("Band karne ke liye tap karo")}</span>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </div>
  );
}
