import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { LocalWikiStore } from '../services/wikiStore';
import { WikiManager } from '../services/wikiManager';

let tmpDir: string;
let store: LocalWikiStore;
let manager: WikiManager;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'regista-mgr-'));
  store = new LocalWikiStore(tmpDir);
  manager = new WikiManager(store);
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('WikiManager.createArticle', () => {
  it('creates an article at the expected path and rebuilds index', async () => {
    const article = await manager.createArticle(
      'education',
      'B.S. CS at MIT',
      { institution: 'MIT' },
      '## Overview\nComputer Science.'
    );

    expect(article.slug).toBe('b-s-cs-at-mit');
    expect(article.path).toBe('wiki/education/b-s-cs-at-mit.md');
    expect(article.metadata.title).toBe('B.S. CS at MIT');
    expect(article.metadata.institution).toBe('MIT');
    expect(article.metadata.type).toBe('education');
    expect(article.metadata.created).toBeTruthy();
    expect(article.metadata.updated).toBeTruthy();

    // Index should exist and list the article
    const index = await store.read('wiki/index.md');
    expect(index.content).toContain('B.S. CS at MIT');
    expect(index.metadata.article_count).toBe(1);
  });

  it('appends -2 to slug on collision', async () => {
    await manager.createArticle('education', 'B.S. CS at MIT', {}, 'first');
    const second = await manager.createArticle('education', 'B.S. CS at MIT', {}, 'second');
    expect(second.slug).toBe('b-s-cs-at-mit-2');
  });
});

describe('WikiManager.updateArticle', () => {
  it('updates metadata and preserves created timestamp', async () => {
    const original = await manager.createArticle(
      'education',
      'B.S. Physics at Caltech',
      { gpa: '3.5' },
      'Original content.'
    );
    const created = original.metadata.created;

    // Wait a tick so updated timestamp differs
    await new Promise((r) => setTimeout(r, 10));

    const updated = await manager.updateArticle(
      'education',
      original.slug,
      { gpa: '3.9' }
    );

    expect(updated.metadata.gpa).toBe('3.9');
    expect(updated.metadata.created).toBe(created);
    expect(updated.metadata.updated).not.toBe(created);
    expect(updated.content).toBe('Original content.');
  });

  it('updates content when provided', async () => {
    const original = await manager.createArticle(
      'education',
      'M.S. Robotics',
      {},
      'Old content.'
    );
    const updated = await manager.updateArticle(
      'education',
      original.slug,
      {},
      'New content.'
    );
    expect(updated.content).toBe('New content.');
  });
});

describe('WikiManager.deleteArticle', () => {
  it('removes article and updates index', async () => {
    const article = await manager.createArticle(
      'education',
      'PhD CS',
      {},
      'Doctoral work.'
    );
    await manager.deleteArticle('education', article.slug);

    const list = await manager.listByCategory('education');
    expect(list).toHaveLength(0);

    const index = await store.read('wiki/index.md');
    expect(index.metadata.article_count).toBe(0);
  });
});

describe('WikiManager.listByCategory', () => {
  it('filters out index.md', async () => {
    await manager.createArticle('education', 'Article 1', {}, 'body');
    const list = await manager.listByCategory('education');
    expect(list.every((a) => a.slug !== 'index')).toBe(true);
  });

  it('returns all categories when no category specified', async () => {
    await manager.createArticle('education', 'Edu 1', {}, 'edu');
    await manager.createArticle('experience', 'Job 1', { company: 'Acme' }, 'job');
    const all = await manager.listByCategory();
    expect(all.length).toBe(2);
  });
});

describe('WikiManager.rebuildIndex', () => {
  it('creates valid index.md with article_count 0 for empty wiki', async () => {
    await manager.rebuildIndex();
    const index = await store.read('wiki/index.md');
    expect(index.metadata.article_count).toBe(0);
    expect(index.content).toContain('# Regista Wiki Index');
  });
});
