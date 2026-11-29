import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// React / framer-motion / icons alag file mein: yeh kabhi kabhi badalte hain. Har update par phone sirf
// apna (chhota) app code dobara download kare, poori 700 KB nahi (service worker purani vendor file rakhta hai).
const VENDOR = /node_modules[\\/](react|react-dom|scheduler|framer-motion|motion-dom|motion-utils|lucide-react|idb-keyval)[\\/]/;
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  build: {
    rollupOptions: {
      output: {
        advancedChunks: { groups: [{ name: 'vendor', test: VENDOR }] },
      },
    },
  },
});
