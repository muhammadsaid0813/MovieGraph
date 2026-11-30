import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/api/routes.ts';
import { MovieGraphDatabase } from './server/db/sqlite.ts';
import { MLService } from './server/ml/service.ts';

async function startServer() {
  const rootDir = process.cwd();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  const mlService = new MLService(rootDir);
  const db = new MovieGraphDatabase(path.join(rootDir, 'data', 'app', 'moviegraph.db'));

  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.use('/api', createApiRouter(mlService, db));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[MovieGraph] Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[MovieGraph] Fatal startup error:', err);
  process.exit(1);
});
