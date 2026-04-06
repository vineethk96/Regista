import express from 'express';
import cors from 'cors';

import { ensureDirectoryStructure } from './utils/scaffold';
import { LocalWikiStore } from './services/wikiStore';
import { WikiManager } from './services/wikiManager';
import { ClaudeService } from './services/claude';
import { createArticlesRouter } from './routes/articles';
import ingestRouter from './routes/ingest';
import generateRouter from './routes/generate';

const app = express();
const PORT = process.env.PORT ?? 3001;
const WIKI_ROOT = process.env.WIKI_ROOT ?? '/data/Regista';

// Singletons — injected into route factories
export const wikiStore = new LocalWikiStore(WIKI_ROOT);
export const wikiManager = new WikiManager(wikiStore);
export const claudeService = new ClaudeService();

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/articles', createArticlesRouter(wikiManager));
app.use('/api/ingest', ingestRouter);
app.use('/api/generate', generateRouter);

async function start() {
  await ensureDirectoryStructure(WIKI_ROOT);
  app.listen(PORT, () => {
    console.log(`API listening on port ${PORT}`);
  });
}

// Only start the server when run directly (not during tests)
if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start:', err);
    process.exit(1);
  });
}

export default app;
