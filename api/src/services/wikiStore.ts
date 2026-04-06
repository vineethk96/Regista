import fs from 'fs/promises';
import path from 'path';
import { parse, serialize } from '../utils/frontmatter';

export interface WikiArticle {
  slug: string;
  path: string;
  metadata: Record<string, unknown>;
  content: string;
}

export interface WikiStore {
  read(relativePath: string): Promise<WikiArticle>;
  write(relativePath: string, metadata: Record<string, unknown>, content: string): Promise<void>;
  delete(relativePath: string): Promise<void>;
  list(directory?: string): Promise<WikiArticle[]>;
  exists(relativePath: string): Promise<boolean>;
}

export class WikiStoreError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'WikiStoreError';
  }
}

export class LocalWikiStore implements WikiStore {
  constructor(private readonly root: string) {}

  private abs(relativePath: string): string {
    return path.join(this.root, relativePath);
  }

  async read(relativePath: string): Promise<WikiArticle> {
    const absPath = this.abs(relativePath);
    let raw: string;
    try {
      raw = await fs.readFile(absPath, 'utf-8');
    } catch (err) {
      throw new WikiStoreError(`Article not found: ${relativePath}`, err);
    }
    const { metadata, content } = parse(raw);
    const slug = path.basename(relativePath, '.md');
    return { slug, path: relativePath, metadata, content };
  }

  async write(
    relativePath: string,
    metadata: Record<string, unknown>,
    content: string
  ): Promise<void> {
    const absPath = this.abs(relativePath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, serialize(metadata, content), 'utf-8');
  }

  async delete(relativePath: string): Promise<void> {
    const absPath = this.abs(relativePath);
    try {
      await fs.unlink(absPath);
    } catch (err) {
      throw new WikiStoreError(`Cannot delete: ${relativePath}`, err);
    }
  }

  async list(directory = 'wiki'): Promise<WikiArticle[]> {
    const absDir = this.abs(directory);
    const articles: WikiArticle[] = [];
    await this.collectArticles(absDir, articles);
    return articles;
  }

  private async collectArticles(
    absDir: string,
    acc: WikiArticle[]
  ): Promise<void> {
    let entries: Awaited<ReturnType<typeof fs.readdir>>;
    try {
      entries = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return; // directory doesn't exist yet — return empty
    }

    await Promise.all(
      entries.map(async (entry) => {
        const entryPath = path.join(absDir, entry.name);
        if (entry.isDirectory()) {
          await this.collectArticles(entryPath, acc);
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
          const relativePath = path.relative(this.root, entryPath);
          try {
            const article = await this.read(relativePath);
            acc.push(article);
          } catch {
            // Skip unreadable files
          }
        }
      })
    );
  }

  async exists(relativePath: string): Promise<boolean> {
    try {
      await fs.access(this.abs(relativePath));
      return true;
    } catch {
      return false;
    }
  }
}
