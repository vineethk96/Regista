import { WikiStore, WikiArticle, WikiStoreError } from './wikiStore';
import { slugify } from '../utils/slugify';

export type ArticleCategory = 'experience' | 'stories' | 'education' | 'projects';

export class WikiManager {
  /** Exposed so streaming endpoints can write directly to generated/ paths. */
  readonly store: WikiStore;

  constructor(store: WikiStore) {
    this.store = store;
  }

  async createArticle(
    category: ArticleCategory,
    title: string,
    metadata: Record<string, unknown>,
    content: string
  ): Promise<WikiArticle> {
    const baseSlug = slugify(title);
    const slug = await this.uniqueSlug(category, baseSlug);
    const relativePath = `wiki/${category}/${slug}.md`;

    const fullMetadata: Record<string, unknown> = {
      ...metadata,
      type: category,
      title,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
    };

    await this.store.write(relativePath, fullMetadata, content);
    await this.rebuildIndex();
    return this.store.read(relativePath);
  }

  async updateArticle(
    category: ArticleCategory,
    slug: string,
    partialMetadata: Record<string, unknown>,
    content?: string
  ): Promise<WikiArticle> {
    const relativePath = `wiki/${category}/${slug}.md`;
    const existing = await this.store.read(relativePath);

    const updatedMetadata: Record<string, unknown> = {
      ...existing.metadata,
      ...partialMetadata,
      updated: new Date().toISOString(),
    };

    const updatedContent = content !== undefined ? content : existing.content;
    await this.store.write(relativePath, updatedMetadata, updatedContent);
    await this.rebuildIndex();
    return this.store.read(relativePath);
  }

  async deleteArticle(category: ArticleCategory, slug: string): Promise<void> {
    const relativePath = `wiki/${category}/${slug}.md`;
    await this.store.delete(relativePath);
    await this.rebuildIndex();
  }

  async listByCategory(category?: ArticleCategory): Promise<WikiArticle[]> {
    const dir = category ? `wiki/${category}` : 'wiki';
    const all = await this.store.list(dir);
    return all.filter((a) => a.slug !== 'index' && !a.slug.startsWith('_'));
  }

  async rebuildIndex(): Promise<void> {
    const all = await this.store.list('wiki');
    const articles = all.filter(
      (a) => a.slug !== 'index' && !a.slug.startsWith('_')
    );

    const grouped = groupBy(articles, (a) => String(a.metadata.type ?? 'other'));
    const count = articles.length;

    let body = '# Regista Wiki Index\n\n';

    for (const [type, group] of Object.entries(grouped)) {
      body += `## ${capitalize(type)} (${group.length})\n`;
      for (const a of group) {
        const title = String(a.metadata.title ?? a.slug);
        const company = a.metadata.company ? ` — ${a.metadata.company}` : '';
        const startDate = a.metadata.start_date ?? a.metadata.start_year;
        const endDate = a.metadata.end_date ?? a.metadata.end_year ?? 'Present';
        const dates = startDate ? ` (${startDate}–${endDate})` : '';
        body += `- **${title}**${company}${dates}\n`;
      }
      body += '\n';
    }

    await this.store.write(
      'wiki/index.md',
      {
        type: 'index',
        article_count: count,
        last_compiled: new Date().toISOString(),
      },
      body
    );
  }

  /** Ensures the slug is unique within the category directory. */
  private async uniqueSlug(
    category: ArticleCategory,
    base: string
  ): Promise<string> {
    const path = `wiki/${category}/${base}.md`;
    if (!(await this.store.exists(path))) return base;

    for (let i = 2; i <= 99; i++) {
      const candidate = `wiki/${category}/${base}-${i}.md`;
      if (!(await this.store.exists(candidate))) return `${base}-${i}`;
    }

    // Fallback: append timestamp
    return `${base}-${Date.now()}`;
  }
}

function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce<Record<string, T[]>>((acc, item) => {
    const k = key(item);
    (acc[k] ??= []).push(item);
    return acc;
  }, {});
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
