import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AnthropicProvider, AuthError, NetworkError } from './anthropic';
import { createProvider } from './factory';

// ── Anthropic SDK mock ────────────────────────────────────────────────────────

const mockCreate = vi.fn();
const mockStream = vi.fn();

vi.mock('@anthropic-ai/sdk', () => {
  class AuthenticationError extends Error {
    status = 401;
    constructor(message = 'Authentication error') {
      super(message);
      this.name = 'AuthenticationError';
    }
  }

  const AnthropicMock = vi.fn().mockImplementation(() => ({
    messages: { create: mockCreate, stream: mockStream },
  }));

  // Attach error classes as static properties
  (AnthropicMock as unknown as { AuthenticationError: unknown }).AuthenticationError =
    AuthenticationError;

  return { default: AnthropicMock };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeMessageResponse(text: string) {
  return {
    content: [{ type: 'text', text }],
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

async function* makeStreamEvents(texts: string[]) {
  yield { type: 'message_start', message: { usage: { input_tokens: 10 } } };
  for (const text of texts) {
    yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
  }
  yield { type: 'message_delta', usage: { output_tokens: texts.length * 2 } };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('AnthropicProvider', () => {
  let provider: AnthropicProvider;

  beforeEach(() => {
    vi.useFakeTimers();
    provider = new AnthropicProvider('test-api-key');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  // Happy path ─────────────────────────────────────────────────────────────────

  it('complete() returns string response for a simple prompt', async () => {
    mockCreate.mockResolvedValueOnce(makeMessageResponse('Hello, world!'));

    const result = await provider.complete({
      messages: [{ role: 'user', content: 'Say hello' }],
    });

    expect(result).toBe('Hello, world!');
  });

  it('complete() stores token usage after a successful call', async () => {
    mockCreate.mockResolvedValueOnce(makeMessageResponse('OK'));

    await provider.complete({ messages: [{ role: 'user', content: 'Hi' }] });

    expect(provider.lastUsage()).toEqual({ inputTokens: 10, outputTokens: 5 });
  });

  it('complete() passes system prompt when provided', async () => {
    mockCreate.mockResolvedValueOnce(makeMessageResponse('Sure'));

    await provider.complete({
      messages: [{ role: 'user', content: 'Hi' }],
      system: 'You are a test bot.',
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ system: 'You are a test bot.' }),
    );
  });

  it('chat() yields streamed text chunks', async () => {
    mockStream.mockReturnValueOnce(makeStreamEvents(['Hello', ', ', 'world!']));

    const chunks: string[] = [];
    for await (const chunk of provider.chat({
      messages: [{ role: 'user', content: 'Hi' }],
    })) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual(['Hello', ', ', 'world!']);
  });

  it('chat() stores token usage from stream events', async () => {
    mockStream.mockReturnValueOnce(makeStreamEvents(['Hi']));

    for await (const _ of provider.chat({
      messages: [{ role: 'user', content: 'Hello' }],
    })) {
      // consume
    }

    expect(provider.lastUsage()).toEqual({ inputTokens: 10, outputTokens: 2 });
  });

  // Error paths ─────────────────────────────────────────────────────────────────

  it('complete() throws AuthError immediately on auth failure (no retries)', async () => {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const AuthErr = (
      Anthropic as unknown as { AuthenticationError: new () => Error }
    ).AuthenticationError;

    mockCreate.mockRejectedValue(new AuthErr());

    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'Hi' }] }),
    ).rejects.toBeInstanceOf(AuthError);

    // Only one attempt — no retries on auth errors
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('complete() retries 3 times on network failure then throws NetworkError', async () => {
    mockCreate.mockRejectedValue(new Error('Network timeout'));

    const completePromise = provider.complete({
      messages: [{ role: 'user', content: 'Hi' }],
    });
    // Attach rejection handler immediately to prevent unhandled rejection
    const assertion = expect(completePromise).rejects.toBeInstanceOf(NetworkError);

    // Advance timers through exponential backoff delays: 1s + 2s
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(2000);

    await assertion;
    expect(mockCreate).toHaveBeenCalledTimes(3);
  });

  it('complete() succeeds on second attempt when first fails', async () => {
    mockCreate
      .mockRejectedValueOnce(new Error('Timeout'))
      .mockResolvedValueOnce(makeMessageResponse('OK'));

    const completePromise = provider.complete({
      messages: [{ role: 'user', content: 'Hi' }],
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(await completePromise).toBe('OK');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  // lastUsage before any call ───────────────────────────────────────────────────

  it('lastUsage() returns null before any call', () => {
    expect(provider.lastUsage()).toBeNull();
  });
});

// ── Factory integration ───────────────────────────────────────────────────────

describe('createProvider', () => {
  it('returns an AnthropicProvider for provider: anthropic', () => {
    const p = createProvider({ provider: 'anthropic', apiKey: 'key' });
    expect(p).toBeInstanceOf(AnthropicProvider);
  });
});
