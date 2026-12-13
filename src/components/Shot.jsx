// Payment / qarz ka screenshot: lagana (form) aur dekhna (tafseel). Group aur do-bande dono mein.
import { t_ } from '../i18n.js';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ImagePlus, X } from 'lucide-react';
import { compressImage, shotUrl, useShotSrc } from '../lib';

// Form ke andar. initial: purani entry (us ka screenshot rakhna / hatana).
// Wapas: [jsx, extra] jahan extra = body mein jodne wali cheez ({ screenshot } ya { removeScreenshot })
export function useShotField(initial) {
  const [shot, setShot] = useState(null); // naya (dataUrl)
  const [keepOld, setKeepOld] = useState(!!(initial && shotUrl(initial)));
  const [err, setErr] = useState('');
  const input = useRef();
  const oldShot = useShotSrc(initial ? shotUrl(initial) : null);
  const preview = shot || (keepOld ? oldShot : null);
  const pick = async (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    setErr('');
    try { setShot(await compressImage(f)); } catch (e) { setErr(e.message); }
  };
  const extra = shot ? { screenshot: shot } : initial && shotUrl(initial) && !keepOld ? { removeScreenshot: true } : {};
  const field = (
    <div className="field">
      <span className="field-label">{t_("Screenshot (agar chaho)")}</span>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
      {preview ? (
        <div className="shot-pick">
          <img src={preview} alt={t_("Payment ka screenshot")} />
          <div>
            <button type="button" className="btn ghost small-g" onClick={() => input.current.click()}>{t_("Badlo")}</button>
            <button type="button" className="btn danger small-g" onClick={() => { setShot(null); setKeepOld(false); }}><X size={15} />{' '}{t_("Hatao")}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="shot-add" onClick={() => input.current.click()}>
          <ImagePlus size={20} />
          <span><strong>{t_("Screenshot lagao")}</strong><small>{t_("Saboot: sab ke record mein rahega")}</small></span>
        </button>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
  return [field, extra];
}

// Tafseel mein: chhota screenshot, tap karo to bara
export function ShotView({ e, title }) {
  const [zoom, setZoom] = useState(false);
  const src = useShotSrc(shotUrl(e));
  if (!src) return null;
  return (
    <section className="shot">
      <h3>{title || t_("Payment ka screenshot")}</h3>
      <button type="button" className="shot-thumb" onClick={() => setZoom(true)} aria-label={t_("Screenshot bara karo")}>
        <img src={src} alt={t_("Screenshot")} loading="lazy" />
      </button>
      {createPortal(<AnimatePresence>
        {zoom && (
          <motion.div className="viewer" onClick={() => setZoom(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.img src={src} alt={t_("Screenshot")} initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.92 }} />
            <span>{t_("Band karne ke liye tap karo")}</span>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </section>
  );
}
