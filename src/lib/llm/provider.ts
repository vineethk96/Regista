export type Role = 'user' | 'assistant';

export type Message = {
  role: Role;
  content: string;
};

export type ChatParams = {
  messages: Message[];
  model?: string;
  maxTokens?: number;
  system?: string;
};

export type Usage = {
  inputTokens: number;
  outputTokens: number;
};

export interface LLMProvider {
  chat(params: ChatParams): AsyncGenerator<string>;
  complete(params: ChatParams): Promise<string>;
  lastUsage(): Usage | null;
}
