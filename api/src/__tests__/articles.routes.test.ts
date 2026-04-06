import request from 'supertest';
import express from 'express';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { LocalWikiStore } from '../services/wikiStore';
import { WikiManager } from '../services/wikiManager';
import { createArticlesRouter } from '../routes/articles';

let tmpDir: string;
let manager: WikiManager;
let app: express.Express;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'regista-routes-'));
  const store = new LocalWikiStore(tmpDir);
  manager = new WikiManager(store);
  app = express();
  app.use(express.json());
  app.use('/api/articles', createArticlesRouter(manager));
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('GET /api/articles', () => {
  it('returns empty grouped object when no articles exist', async () => {
    const res = await request(app).get('/api/articles');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({});
  });

  it('returns articles grouped by type after creating one', async () => {
    await manager.createArticle('education', 'B.S. CS', {}, 'content');
    const res = await request(app).get('/api/articles');
    expect(res.status).toBe(200);
    expect(res.body.data.education).toHaveLength(1);
  });
});

describe('GET /api/articles/:category', () => {
  it('returns 400 for invalid category', async () => {
    const res = await request(app).get('/api/articles/invalid');
    expect(res.status).toBe(400);
  });

  it('returns empty array for empty category', async () => {
    const res = await request(app).get('/api/articles/education');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('GET /api/articles/:category/:slug', () => {
  it('returns the article when it exists', async () => {
    const created = await manager.createArticle('education', 'B.S. CS', { institution: 'MIT' }, 'body');
    const res = await request(app).get(`/api/articles/education/${created.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.data.metadata.institution).toBe('MIT');
  });

  it('returns 404 when article does not exist', async () => {
    const res = await request(app).get('/api/articles/education/ghost-article');
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/articles/:category/:slug', () => {
  it('updates the article metadata', async () => {
    const created = await manager.createArticle('education', 'B.S. CS', { gpa: '3.5' }, 'body');
    const res = await request(app)
      .put(`/api/articles/education/${created.slug}`)
      .send({ metadata: { gpa: '3.9' } });
    expect(res.status).toBe(200);
    expect(res.body.data.metadata.gpa).toBe('3.9');
  });

  it('returns 404 for non-existent article', async () => {
    const res = await request(app)
      .put('/api/articles/education/ghost-slug')
      .send({ metadata: {} });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/articles/:category/:slug', () => {
  it('deletes the article and returns 204', async () => {
    const created = await manager.createArticle('education', 'Test Article', {}, 'body');
    const res = await request(app).delete(`/api/articles/education/${created.slug}`);
    expect(res.status).toBe(204);

    const check = await request(app).get(`/api/articles/education/${created.slug}`);
    expect(check.status).toBe(404);
  });

  it('returns 404 when article does not exist', async () => {
    const res = await request(app).delete('/api/articles/education/nobody');
    expect(res.status).toBe(404);
  });
});
