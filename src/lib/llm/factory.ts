import { AnthropicProvider } from './anthropic';
import type { LLMProvider } from './provider';

export type ProviderName = 'anthropic';

export type ProviderConfig = {
  provider: ProviderName;
  apiKey: string;
};

export function createProvider(config: ProviderConfig): LLMProvider {
  if (config.provider === 'anthropic') {
    return new AnthropicProvider(config.apiKey);
  }

  // Type-exhaustive guard — should never be reached with the current type definition
  const _exhaustive: never = config.provider;
  throw new Error(`Unknown LLM provider: ${_exhaustive}`);
}
