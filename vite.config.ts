import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// No GitHub Pages o site vive em /<nome-do-repo>/ (o workflow define VITE_BASE); localmente fica na raiz.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1200,
    // duas páginas: o site e o Ministério das Senhas (CMS com palavra-passe)
    rollupOptions: { input: { main: 'index.html', ministerio: 'ministerio.html' } },
  },
})
