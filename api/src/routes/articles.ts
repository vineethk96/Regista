import { Router, Request, Response } from 'express';
import { WikiManager, ArticleCategory } from '../services/wikiManager';
import { WikiStoreError } from '../services/wikiStore';

const VALID_CATEGORIES: ArticleCategory[] = [
  'experience',
  'stories',
  'education',
  'projects',
];

function isValidCategory(cat: string): cat is ArticleCategory {
  return VALID_CATEGORIES.includes(cat as ArticleCategory);
}

export function createArticlesRouter(manager: WikiManager): Router {
  const router = Router();

  // GET /api/articles — list all, grouped by category
  router.get('/', async (_req: Request, res: Response) => {
    try {
      const all = await manager.listByCategory();
      const grouped = all.reduce<Record<string, typeof all>>((acc, article) => {
        const cat = String(article.metadata.type ?? 'other');
        (acc[cat] ??= []).push(article);
        return acc;
      }, {});
      res.json({ data: grouped });
    } catch (err) {
      res.status(500).json({ error: 'Failed to list articles' });
    }
  });

  // GET /api/articles/:category — list by category
  router.get('/:category', async (req: Request, res: Response) => {
    const { category } = req.params;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: `Invalid category: ${category}` });
      return;
    }
    try {
      const articles = await manager.listByCategory(category);
      res.json({ data: articles });
    } catch (err) {
      res.status(500).json({ error: 'Failed to list articles' });
    }
  });

  // GET /api/articles/:category/:slug — get single article
  router.get('/:category/:slug', async (req: Request, res: Response) => {
    const { category, slug } = req.params;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: `Invalid category: ${category}` });
      return;
    }
    try {
      const article = await manager.store.read(`wiki/${category}/${slug}.md`);
      res.json({ data: article });
    } catch (err) {
      if (err instanceof WikiStoreError) {
        res.status(404).json({ error: `Article not found: ${category}/${slug}` });
      } else {
        res.status(500).json({ error: 'Failed to read article' });
      }
    }
  });

  // PUT /api/articles/:category/:slug — update article
  router.put('/:category/:slug', async (req: Request, res: Response) => {
    const { category, slug } = req.params;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: `Invalid category: ${category}` });
      return;
    }
    const { metadata, content } = req.body as {
      metadata?: Record<string, unknown>;
      content?: string;
    };
    try {
      const article = await manager.updateArticle(
        category,
        slug,
        metadata ?? {},
        content
      );
      res.json({ data: article });
    } catch (err) {
      if (err instanceof WikiStoreError) {
        res.status(404).json({ error: `Article not found: ${category}/${slug}` });
      } else {
        res.status(500).json({ error: 'Failed to update article' });
      }
    }
  });

  // DELETE /api/articles/:category/:slug — delete article
  router.delete('/:category/:slug', async (req: Request, res: Response) => {
    const { category, slug } = req.params;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: `Invalid category: ${category}` });
      return;
    }
    try {
      await manager.deleteArticle(category, slug);
      res.status(204).send();
    } catch (err) {
      if (err instanceof WikiStoreError) {
        res.status(404).json({ error: `Article not found: ${category}/${slug}` });
      } else {
        res.status(500).json({ error: 'Failed to delete article' });
      }
    }
  });

  return router;
}

export default createArticlesRouter;
