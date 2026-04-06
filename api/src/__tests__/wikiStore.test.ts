import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { LocalWikiStore, WikiStoreError } from '../services/wikiStore';

let tmpDir: string;
let store: LocalWikiStore;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'regista-test-'));
  store = new LocalWikiStore(tmpDir);
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('LocalWikiStore', () => {
  describe('write + read', () => {
    it('round-trips metadata and content', async () => {
      const meta = { type: 'education', title: 'B.S. CS', institution: 'MIT' };
      const content = '## Overview\n\nComputer Science degree.';
      await store.write('wiki/education/bs-cs.md', meta, content);
      const article = await store.read('wiki/education/bs-cs.md');

      expect(article.slug).toBe('bs-cs');
      expect(article.path).toBe('wiki/education/bs-cs.md');
      expect(article.metadata.title).toBe('B.S. CS');
      expect(article.metadata.institution).toBe('MIT');
      expect(article.content).toBe(content);
    });
  });

  describe('list', () => {
    it('returns all .md files in directory', async () => {
      await store.write('wiki/education/article-1.md', { title: 'A1' }, 'Content 1');
      await store.write('wiki/education/article-2.md', { title: 'A2' }, 'Content 2');
      const articles = await store.list('wiki/education');

      expect(articles).toHaveLength(2);
      const titles = articles.map((a) => a.metadata.title).sort();
      expect(titles).toEqual(['A1', 'A2']);
    });

    it('returns empty array for empty or missing directory', async () => {
      const articles = await store.list('wiki/education');
      expect(articles).toEqual([]);
    });

    it('recurses into subdirectories', async () => {
      await store.write('wiki/experience/job1.md', { title: 'Job 1' }, 'exp');
      await store.write('wiki/education/edu1.md', { title: 'Edu 1' }, 'edu');
      const articles = await store.list('wiki');
      expect(articles).toHaveLength(2);
    });
  });

  describe('delete', () => {
    it('removes the file and exists returns false', async () => {
      await store.write('wiki/education/test.md', { title: 'Test' }, 'body');
      await store.delete('wiki/education/test.md');
      expect(await store.exists('wiki/education/test.md')).toBe(false);
    });

    it('throws WikiStoreError when file does not exist', async () => {
      await expect(store.delete('wiki/education/nope.md')).rejects.toThrow(WikiStoreError);
    });
  });

  describe('read', () => {
    it('throws WikiStoreError when file does not exist', async () => {
      await expect(store.read('wiki/education/ghost.md')).rejects.toThrow(WikiStoreError);
    });
  });

  describe('exists', () => {
    it('returns true for existing file, false for missing', async () => {
      await store.write('wiki/education/present.md', {}, 'body');
      expect(await store.exists('wiki/education/present.md')).toBe(true);
      expect(await store.exists('wiki/education/absent.md')).toBe(false);
    });
  });
});
