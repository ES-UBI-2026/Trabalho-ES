import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } }, // "@/components/ui/..." (shadcn)
  // O browser chama /api no mesmo endereço; o Vite reencaminha para o backend (sem CORS).
  server: { proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:3000' } }, // API_URL: para apontar a outra API (por exemplo, numa porta de teste) // a API só escuta em 127.0.0.1 (HOST no backend/.env)
  test: { environment: 'jsdom', globals: true },
});
