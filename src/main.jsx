import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import '@fontsource/noto-naskh-arabic/arabic-400.css';
import '@fontsource/noto-naskh-arabic/arabic-700.css';
import './styles.css';
import './dark.css';
import App from './App';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').then((reg) => {
    // Har dafa app khulne par naya version check
    // Naya version check: har dafa app kholne par nahi, aadhe ghante mein ek dafa
    let lastUp = 0;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastUp > 30 * 60e3) { lastUp = Date.now(); reg.update().catch(() => {}); } });
  }));
  // Naya version aa gaya: jab app background mein jaye tab chupke se reload
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    const reload = () => document.visibilityState === 'hidden' && location.reload();
    document.addEventListener('visibilitychange', reload);
  });
}
