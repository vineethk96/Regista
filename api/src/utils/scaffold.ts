import fs from 'fs/promises';
import path from 'path';
import { serialize } from './frontmatter';

const DIRECTORIES = [
  'raw',
  'wiki/experience',
  'wiki/stories',
  'wiki/education',
  'wiki/projects',
  'generated/resumes',
  'generated/analysis',
];

const INITIAL_INDEX_METADATA = {
  type: 'index',
  article_count: 0,
  last_compiled: new Date().toISOString(),
};

const INITIAL_INDEX_CONTENT = `# Regista Wiki Index

No articles yet. Upload a resume or add your experience to get started.`;

export async function ensureDirectoryStructure(wikiRoot: string): Promise<void> {
  for (const dir of DIRECTORIES) {
    await fs.mkdir(path.join(wikiRoot, dir), { recursive: true });
  }

  const indexPath = path.join(wikiRoot, 'wiki', 'index.md');
  try {
    await fs.access(indexPath);
  } catch {
    // Doesn't exist — create it
    await fs.writeFile(
      indexPath,
      serialize(INITIAL_INDEX_METADATA, INITIAL_INDEX_CONTENT),
      'utf-8'
    );
  }
}
