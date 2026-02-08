import { type BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { AgentConfig, LLMProvider } from "../config.js";

// ============================================
// LLM Provider Factory
// ============================================

/**
 * Creates a LangChain chat model based on the configured provider.
 *
 * Supports:
 * - **OpenAI**: GPT-4o, GPT-4, GPT-3.5-turbo, etc.
 * - **Anthropic**: Claude 3 Opus, Sonnet, Haiku, etc.
 * - **Google**: Gemini Pro, Gemini Ultra, etc.
 *
 * The provider is loaded dynamically to avoid bundling unused SDKs.
 *
 * @param config - The agent configuration (from `loadConfig()`)
 * @returns A LangChain `BaseChatModel` instance ready for use
 *
 * @example
 * ```ts
 * import { loadConfig, createLLM } from "@ai-agent/core";
 *
 * const config = loadConfig();
 * const llm = await createLLM(config);
 * const response = await llm.invoke("Hello!");
 * ```
 */
export async function createLLM(config: AgentConfig): Promise<BaseChatModel> {
  const { provider, apiKey, model, temperature } = config.llm;

  switch (provider) {
    case "openai":
      return createOpenAI(apiKey, model, temperature);

    case "anthropic":
      return createAnthropic(apiKey, model, temperature);

    case "google":
      return createGoogle(apiKey, model, temperature);

    default: {
      const _exhaustive: never = provider;
      throw new Error(`Unknown LLM provider: ${_exhaustive}`);
    }
  }
}

// ============================================
// Provider-specific constructors (dynamic imports)
// ============================================

async function createOpenAI(
  apiKey: string,
  model: string,
  temperature: number,
): Promise<BaseChatModel> {
  const { ChatOpenAI } = await import("@langchain/openai");

  return new ChatOpenAI({
    openAIApiKey: apiKey,
    modelName: model,
    temperature,
    streaming: true,
  });
}

async function createAnthropic(
  apiKey: string,
  model: string,
  temperature: number,
): Promise<BaseChatModel> {
  const { ChatAnthropic } = await import("@langchain/anthropic");

  return new ChatAnthropic({
    anthropicApiKey: apiKey,
    modelName: model,
    temperature,
    streaming: true,
  });
}

async function createGoogle(
  apiKey: string,
  model: string,
  temperature: number,
): Promise<BaseChatModel> {
  const { ChatGoogleGenerativeAI } = await import("@langchain/google-genai");

  return new ChatGoogleGenerativeAI({
    apiKey,
    model,
    temperature,
    streaming: true,
  });
}

// ============================================
// Utility
// ============================================

/**
 * Returns a human-readable label for the current LLM configuration.
 * Useful for logging or displaying in the UI.
 *
 * @example
 * ```ts
 * getLLMLabel(config); // "openai / gpt-4o"
 * ```
 */
export function getLLMLabel(config: AgentConfig): string {
  return `${config.llm.provider} / ${config.llm.model}`;
}

/**
 * List of supported providers and their default models.
 * Useful for CLI help text or UI dropdowns.
 */
export const SUPPORTED_PROVIDERS: Record<
  LLMProvider,
  { label: string; defaultModel: string; models: string[] }
> = {
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-4o",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
  },
  anthropic: {
    label: "Anthropic",
    defaultModel: "claude-sonnet-4-20250514",
    models: [
      "claude-sonnet-4-20250514",
      "claude-3-5-sonnet-20241022",
      "claude-3-opus-20240229",
      "claude-3-haiku-20240307",
    ],
  },
  google: {
    label: "Google",
    defaultModel: "gemini-pro",
    models: ["gemini-pro", "gemini-ultra", "gemini-1.5-pro", "gemini-1.5-flash"],
  },
};
