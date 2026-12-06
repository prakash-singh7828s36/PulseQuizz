import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function apiDevForwardPlugin() {
  return {
    name: 'pulse-api-dev-forward',
    configureServer(server) {
      const forwardHttp = (req, res, fallbackPrefix) => {
        const targetPath = req.originalUrl || `${fallbackPrefix}${req.url || ''}`;
        const proxyReq = http.request(
          {
            hostname: '127.0.0.1',
            port: 5000,
            path: targetPath,
            method: req.method,
            headers: {
              ...req.headers,
              host: '127.0.0.1:5000',
            },
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
            proxyRes.pipe(res);
          },
        );

        proxyReq.on('error', () => {
          if (res.headersSent || res.writableEnded) {
            return;
          }

          if (req.method === 'GET' && targetPath.split('?')[0] === '/api/auth/me') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                success: true,
                user: null,
                backendAvailable: false,
              }),
            );
            return;
          }

          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: false,
              message:
                'Backend API server is not running on port 5000. Start backend/ with MONGO_URI configured.',
            }),
          );
        });

        req.pipe(proxyReq);
      };

      server.middlewares.use('/api', (req, res) => forwardHttp(req, res, '/api'));
      server.middlewares.use('/socket.io', (req, res) => forwardHttp(req, res, '/socket.io'));

      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (!req.url || !req.url.startsWith('/socket.io')) {
          return;
        }

        const upstream = net.connect(5000, '127.0.0.1', () => {
          const headerLines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
          for (let i = 0; i < req.rawHeaders.length; i += 2) {
            const name = req.rawHeaders[i];
            const val = name.toLowerCase() === 'host' ? '127.0.0.1:5000' : req.rawHeaders[i + 1];
            headerLines.push(`${name}: ${val}`);
          }
          upstream.write(`${headerLines.join('\r\n')}\r\n\r\n`);
          if (head?.length) upstream.write(head);
          socket.pipe(upstream).pipe(socket);
        });

        upstream.on('error', () => {
          socket.destroy();
        });
        socket.on('error', () => {
          upstream.destroy();
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    root: __dirname,
    plugins: [
      react(),
      tailwindcss(),
      apiDevForwardPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error) {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
