// Upar wala shisha-numa switch: "Mera" (apna paisa) ya dost ke saath wala khata
import { t_ } from '../i18n.js';
import { motion } from 'framer-motion';

export default function ModeSwitch({ mode, onChange, otherName, dot }) {
  const opts = [{ id: 'mera', label: t_("Mera|mode") }, { id: 'dosti', label: otherName }];
  return (
    <div className="mode-switch" role="tablist" aria-label={t_("Kaun sa hisaab")}>
      {opts.map((o) => (
        <button key={o.id} role="tab" aria-selected={mode === o.id} className={mode === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {mode === o.id && <motion.span layoutId="mode-thumb" className="ms-thumb" transition={{ type: 'spring', stiffness: 520, damping: 34 }} />}
          <span className="ms-label">{o.label}</span>
          {o.id === 'dosti' && dot && <i className="ms-dot" />}
        </button>
      ))}
    </div>
  );
}
