import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { initDatabase } from './server/db.ts';
import { runIdRetentionCleanup } from './server/retention.ts';
import { apiRouter } from './server/routes.ts';

async function startServer() {
  initDatabase();

  // Run automatic ID photo retention cleanup on startup and every hour
  runIdRetentionCleanup();
  setInterval(() => {
    try {
      runIdRetentionCleanup();
    } catch {
      // ignore scheduled cleanup transient errors
    }
  }, 60 * 60 * 1000);

  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Luna Hotel Kiosk & PMS server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
