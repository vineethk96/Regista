import Anthropic from '@anthropic-ai/sdk';
import type { LLMProvider, ChatParams, Usage } from './provider';

const DEFAULT_MODEL = 'claude-opus-4-6';
const DEFAULT_MAX_TOKENS = 8096;
const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 1000;

export class AuthError extends Error {
  constructor(message = 'Invalid API key') {
    super(message);
    this.name = 'AuthError';
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

export class AnthropicProvider implements LLMProvider {
  private client: Anthropic;
  private _lastUsage: Usage | null = null;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  }

  lastUsage(): Usage | null {
    return this._lastUsage;
  }

  async *chat(params: ChatParams): AsyncGenerator<string> {
    const model = params.model ?? DEFAULT_MODEL;
    const maxTokens = params.maxTokens ?? DEFAULT_MAX_TOKENS;

    const stream = this.client.messages.stream({
      model,
      max_tokens: maxTokens,
      ...(params.system !== undefined ? { system: params.system } : {}),
      messages: params.messages,
    });

    let inputTokens = 0;
    let outputTokens = 0;

    for await (const event of stream) {
      if (event.type === 'message_start') {
        inputTokens = event.message.usage.input_tokens;
      } else if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
      } else if (event.type === 'message_delta') {
        outputTokens = event.usage.output_tokens;
      }
    }

    this._lastUsage = { inputTokens, outputTokens };
  }

  async complete(params: ChatParams): Promise<string> {
    return this._withRetry(() => this._complete(params));
  }

  private async _complete(params: ChatParams): Promise<string> {
    const model = params.model ?? DEFAULT_MODEL;
    const maxTokens = params.maxTokens ?? DEFAULT_MAX_TOKENS;

    const response = await this.client.messages.create({
      model,
      max_tokens: maxTokens,
      ...(params.system !== undefined ? { system: params.system } : {}),
      messages: params.messages,
    });

    this._lastUsage = {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };

    const block = response.content[0];
    if (!block || block.type !== 'text') {
      throw new NetworkError('Unexpected response content type from Anthropic');
    }
    return block.text;
  }

  private async _withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error = new NetworkError('Unknown error');

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        return await fn();
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError) {
          throw new AuthError();
        }

        lastError = err instanceof Error ? err : new Error(String(err));

        if (attempt < MAX_RETRIES - 1) {
          await this._delay(BASE_RETRY_DELAY_MS * 2 ** attempt);
        }
      }
    }

    throw new NetworkError(
      `Request failed after ${MAX_RETRIES} attempts: ${lastError.message}`,
    );
  }

  private _delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
