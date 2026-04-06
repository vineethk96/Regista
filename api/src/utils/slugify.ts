/**
 * Convert a title string to a safe, lowercase filename slug.
 * e.g. "Senior Engineer & Architect (2020–2023)" → "senior-engineer-architect-2020-2023"
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[–—]/g, '-')        // em/en dashes → hyphen
    .replace(/\./g, ' ')          // periods → space (handles abbreviations like B.S.)
    .replace(/[^a-z0-9\s-]/g, '') // strip remaining non-alphanumeric (except spaces, hyphens)
    .trim()
    .replace(/\s+/g, '-')         // spaces → hyphens
    .replace(/-+/g, '-')          // collapse consecutive hyphens
    .replace(/^-|-$/g, '');       // strip leading/trailing hyphens
}
