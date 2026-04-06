import matter from 'gray-matter';

export function parse(fileContent: string): {
  metadata: Record<string, unknown>;
  content: string;
} {
  const { data, content } = matter(fileContent);
  return { metadata: data as Record<string, unknown>, content: content.trim() };
}

export function serialize(
  metadata: Record<string, unknown>,
  content: string
): string {
  return matter.stringify(content, metadata);
}
