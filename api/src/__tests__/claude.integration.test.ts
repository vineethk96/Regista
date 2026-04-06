/**
 * Integration tests — require a live ANTHROPIC_API_KEY.
 * Run manually: ANTHROPIC_API_KEY=sk-ant-... npx jest claude.integration
 */

const SKIP = !process.env.ANTHROPIC_API_KEY;

import { ClaudeService, ClaudeParseError } from '../services/claude';
import { ParsedResumeSchema } from '../schemas/resumeSchema';
import { z } from 'zod';

const RESUME_SNIPPET = `
John Smith
john@example.com | (555) 123-4567 | San Francisco, CA

EXPERIENCE
Senior Software Engineer — Acme Corp (2021–Present)
- Led migration of monolith to microservices, reducing deploy time by 60%
- Mentored 3 junior engineers

Software Engineer — Beta Inc (2018–2021)
- Built REST APIs serving 2M daily requests
- Skills: Node.js, TypeScript, PostgreSQL

EDUCATION
B.S. Computer Science — State University (2014–2018)
GPA: 3.8
`;

const RESUME_PARSER_SYSTEM = `You are a resume parser. Extract structured information from the
following resume text. Return ONLY a valid JSON object. Do not include any text before or after the JSON.

Schema:
{
  "contact": { "name": "string", "email": "string or null", "phone": "string or null", "location": "string or null" },
  "experience": [{ "role": "string", "company": "string", "start_date": "string", "end_date": "string", "accomplishments": ["string"], "skills": ["string"] }],
  "education": [{ "institution": "string", "degree": "string", "field": "string", "end_year": "string" }],
  "skills": []
}`;

describe('ClaudeService integration', () => {
  let service: ClaudeService;

  beforeAll(() => {
    service = new ClaudeService();
  });

  (SKIP ? it.skip : it)(
    'parseWithRetry returns validated ParsedResume for real resume snippet',
    async () => {
      const result = await service.parseWithRetry(
        RESUME_PARSER_SYSTEM,
        RESUME_SNIPPET,
        ParsedResumeSchema
      );
      expect(result.contact.name).toBeTruthy();
      expect(result.experience.length).toBeGreaterThan(0);
    },
    30_000 // 30s timeout
  );

  (SKIP ? it.skip : it)(
    'stream yields at least one chunk',
    async () => {
      const chunks: string[] = [];
      for await (const chunk of service.stream('You are helpful.', 'Say hello in one word.')) {
        chunks.push(chunk);
      }
      expect(chunks.length).toBeGreaterThan(0);
    },
    30_000
  );
});

describe('ClaudeService parseWithRetry (mocked)', () => {
  it('throws ClaudeParseError after two failed validations', async () => {
    const service = new ClaudeService();
    // Mock parse to always return something that fails schema validation
    jest.spyOn(service as any, 'parse').mockResolvedValue({ garbage: true });

    const schema = z.object({ required_field: z.string() });

    await expect(
      service.parseWithRetry('system', 'user', schema)
    ).rejects.toThrow(ClaudeParseError);
  });
});
