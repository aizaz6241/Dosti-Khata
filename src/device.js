// Is phone ki pehchan (Devices list mein naam ke liye): model (Android Chrome deta hai) aur app ya browser
let cached = null;
export async function deviceInfo() {
  if (cached) return cached;
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
  let model = '';
  try {
    const h = await navigator.userAgentData?.getHighEntropyValues?.(['model']);
    model = String(h?.model || '').slice(0, 40);
  } catch { /* nahi mila to koi baat nahi */ }
  cached = { model, standalone: !!standalone };
  return cached;
}
