import { extractJSON, JsonExtractionError } from '../utils/jsonExtractor';

describe('extractJSON', () => {
  it('parses a plain JSON string', () => {
    const result = extractJSON('{"name":"Alice","age":30}');
    expect(result).toEqual({ name: 'Alice', age: 30 });
  });

  it('extracts JSON from ```json fences', () => {
    const input = 'Here is your result:\n```json\n{"role":"Engineer"}\n```\nDone.';
    expect(extractJSON(input)).toEqual({ role: 'Engineer' });
  });

  it('extracts JSON from response with preamble and postamble', () => {
    const input = 'Sure, here you go: {"company":"Acme","role":"SWE"} Hope that helps!';
    expect(extractJSON(input)).toEqual({ company: 'Acme', role: 'SWE' });
  });

  it('handles nested objects', () => {
    const input = '{"contact":{"name":"Bob","email":"bob@example.com"},"skills":[]}';
    const result = extractJSON(input) as { contact: { name: string } };
    expect(result.contact.name).toBe('Bob');
  });

  it('throws JsonExtractionError for plain English prose', () => {
    expect(() => extractJSON('This is just a sentence with no JSON at all.')).toThrow(
      JsonExtractionError
    );
  });

  it('throws JsonExtractionError for empty string', () => {
    expect(() => extractJSON('')).toThrow(JsonExtractionError);
  });
});
