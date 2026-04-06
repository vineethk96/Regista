export class JsonExtractionError extends Error {
  constructor(public readonly rawText: string) {
    super('Could not extract valid JSON from Claude response');
    this.name = 'JsonExtractionError';
  }
}

/**
 * Extract a JSON value from a Claude response string using three strategies:
 * 1. Parse the whole response as JSON.
 * 2. Find JSON inside ```json … ``` fences.
 * 3. Find the first { … } block via greedy regex.
 */
export function extractJSON(text: string): unknown {
  // Strategy 1: entire response is valid JSON
  try {
    return JSON.parse(text);
  } catch {
    // fall through
  }

  // Strategy 2: JSON inside ```json ... ``` fences
  const fenced = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      // fall through
    }
  }

  // Strategy 3: first { ... } block (greedy — matches outermost braces)
  const braceMatch = text.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    try {
      return JSON.parse(braceMatch[0]);
    } catch {
      // fall through
    }
  }

  throw new JsonExtractionError(text);
}
