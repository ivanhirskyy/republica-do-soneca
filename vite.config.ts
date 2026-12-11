import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// No GitHub Pages o site vive em /<nome-do-repo>/ (o workflow define VITE_BASE); localmente fica na raiz.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1200,
    // páginas: o site, o Ministério das Senhas (CMS com palavra-passe) e a visita à casa
    rollupOptions: { input: { main: 'index.html', ministerio: 'ministerio.html', casa: 'casa.html' } },
  },
})
