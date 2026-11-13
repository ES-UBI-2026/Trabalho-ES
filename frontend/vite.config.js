import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // O browser chama /api no mesmo endereço; o Vite reencaminha para o backend (sem CORS).
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } }, // a API só escuta em 127.0.0.1 (HOST no backend/.env)
  test: { environment: 'jsdom', globals: true },
});
