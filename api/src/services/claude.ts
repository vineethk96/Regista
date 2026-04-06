import Anthropic from '@anthropic-ai/sdk';
import { z, ZodSchema } from 'zod';
import { extractJSON, JsonExtractionError } from '../utils/jsonExtractor';

const MODEL = 'claude-sonnet-4-6';

export class ClaudeParseError extends Error {
  constructor(
    message: string,
    public readonly rawResponse: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'ClaudeParseError';
  }
}

export class ClaudeService {
  private readonly client: Anthropic;

  constructor() {
    this.client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }

  /** Non-streaming call — returns extracted JSON (unvalidated). */
  async parse(systemPrompt: string, userContent: string): Promise<unknown> {
    const response = await this.client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    });

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    return extractJSON(text);
  }

  /** Streaming call — yields text chunks as an async generator. */
  async *stream(
    systemPrompt: string,
    userContent: string
  ): AsyncGenerator<string> {
    const stream = this.client.messages.stream({
      model: MODEL,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    });

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
      }
    }
  }

  /**
   * Parse Claude's response and validate against a Zod schema.
   * Retries once with a stricter prompt on validation failure.
   */
  async parseWithRetry<T>(
    systemPrompt: string,
    userContent: string,
    schema: ZodSchema<T>
  ): Promise<T> {
    const RETRY_SUFFIX =
      '\n\nIMPORTANT: Your previous response was not valid JSON. ' +
      'Return ONLY a JSON object with no other text, no markdown fences, no explanation.';

    let lastRawResponse = '';

    for (let attempt = 0; attempt <= 1; attempt++) {
      const prompt = attempt === 0 ? systemPrompt : systemPrompt + RETRY_SUFFIX;
      let raw: unknown;

      try {
        raw = await this.parse(prompt, userContent);
        lastRawResponse = JSON.stringify(raw);
      } catch (err) {
        if (err instanceof JsonExtractionError) {
          lastRawResponse = err.rawText;
          if (attempt < 1) continue;
          throw new ClaudeParseError(
            'Failed to extract JSON from Claude response after retry',
            lastRawResponse,
            err
          );
        }
        throw err;
      }

      const result = schema.safeParse(raw);
      if (result.success) return result.data;

      if (attempt < 1) continue;

      throw new ClaudeParseError(
        `Claude response failed schema validation: ${result.error.message}`,
        lastRawResponse,
        result.error
      );
    }

    // TypeScript requires a return path — unreachable
    throw new ClaudeParseError('Unexpected parse failure', lastRawResponse);
  }
}
