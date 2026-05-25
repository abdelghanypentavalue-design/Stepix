import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    server: {
        port: 5173,
        headers: {
            // Dev-only CSP to avoid noisy browser/DevTools connection warnings
            'Content-Security-Policy': "default-src 'self' http: https: data: blob: ws:; connect-src 'self' http: https: ws:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https:; script-src 'self' 'unsafe-eval' 'unsafe-inline';",
        },
        proxy: {
            '/api': { target: 'http://localhost:4000', changeOrigin: true },
            '/socket.io': { target: 'http://localhost:4000', ws: true },
        },
    },
});
