import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_PROXY || 'http://127.0.0.1:7100';
  const liveApi = apiTarget.startsWith('https://');

  return {
    plugins: [react(), tailwindcss()],
    // The clinic is found from the web address, so the original host must reach the API unchanged.
    server: {
      host: '127.0.0.1',
      allowedHosts: ['.localhost'],
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: liveApi,
          secure: true,
          configure(proxy) {
            proxy.on('proxyReq', (proxyReq, req) => {
              // Render sees its own host. Send the clinic/admin address in Origin so the API can pick the right clinic.
              if (liveApi && req.headers.host) proxyReq.setHeader('Origin', `http://${req.headers.host}`);
            });
          },
        },
      },
    },
    build: { chunkSizeWarningLimit: 900 },
  };
});
