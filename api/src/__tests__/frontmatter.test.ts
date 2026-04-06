import { parse, serialize } from '../utils/frontmatter';

describe('frontmatter', () => {
  it('round-trips metadata and content', () => {
    const meta = { type: 'education', title: 'B.S. CS', skills: ['Python', 'ML'] };
    const content = '## Overview\n\nSome content here.';
    const serialized = serialize(meta, content);
    const parsed = parse(serialized);

    expect(parsed.metadata).toMatchObject(meta);
    expect(parsed.content).toBe(content);
  });

  it('handles empty content', () => {
    const meta = { type: 'index', article_count: 0 };
    const { metadata, content } = parse(serialize(meta, ''));
    expect(metadata.type).toBe('index');
    expect(content).toBe('');
  });

  it('parse returns empty metadata for file with no frontmatter', () => {
    const { metadata, content } = parse('# Just some markdown\n\nNo frontmatter.');
    expect(metadata).toEqual({});
    expect(content).toBe('# Just some markdown\n\nNo frontmatter.');
  });
});

describe('slugify', () => {
  // Import here to keep test file self-contained
  const { slugify } = require('../utils/slugify');

  it('converts spaces to hyphens and lowercases', () => {
    expect(slugify('Senior Software Engineer')).toBe('senior-software-engineer');
  });

  it('strips special characters', () => {
    expect(slugify('Engineer & Architect (2020–2023)')).toBe('engineer-architect-2020-2023');
  });

  it('collapses multiple hyphens', () => {
    expect(slugify('A  B   C')).toBe('a-b-c');
  });

  it('strips leading and trailing hyphens', () => {
    expect(slugify('  hello world  ')).toBe('hello-world');
  });

  it('handles em-dash and en-dash', () => {
    expect(slugify('2020—2023')).toBe('2020-2023');
    expect(slugify('2020–2023')).toBe('2020-2023');
  });
});
