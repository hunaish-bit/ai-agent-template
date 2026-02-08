import type { Embeddings } from "@langchain/core/embeddings";
import type { AgentConfig, EmbeddingProvider } from "../config.js";

// ============================================
// Embedding Model Factory
// ============================================

/**
 * Creates a LangChain embeddings model based on the configured provider.
 *
 * Supports:
 * - **OpenAI**: text-embedding-3-small, text-embedding-3-large, text-embedding-ada-002
 * - **Ollama**: Any locally-hosted embedding model (nomic-embed-text, mxbai-embed-large, etc.)
 *
 * Dynamic imports ensure only the selected provider SDK is loaded.
 *
 * @param config - The agent configuration (from `loadConfig()`)
 * @returns A LangChain `Embeddings` instance
 *
 * @example
 * ```ts
 * const config = loadConfig();
 * const embeddings = await createEmbeddings(config);
 * const vector = await embeddings.embedQuery("Hello world");
 * ```
 */
export async function createEmbeddings(config: AgentConfig): Promise<Embeddings> {
  const { provider, model, apiKey } = config.embedding;

  switch (provider) {
    case "openai":
      return createOpenAIEmbeddings(apiKey ?? config.llm.apiKey, model);

    case "ollama":
      return createOllamaEmbeddings(model);

    default: {
      const _exhaustive: never = provider;
      throw new Error(`Unknown embedding provider: ${_exhaustive}`);
    }
  }
}

// ============================================
// Provider-specific constructors
// ============================================

async function createOpenAIEmbeddings(
  apiKey: string,
  model: string,
): Promise<Embeddings> {
  const { OpenAIEmbeddings } = await import("@langchain/openai");

  return new OpenAIEmbeddings({
    openAIApiKey: apiKey,
    modelName: model,
  });
}

async function createOllamaEmbeddings(model: string): Promise<Embeddings> {
  const { OllamaEmbeddings } = await import("@langchain/ollama");

  return new OllamaEmbeddings({
    model,
  });
}

/**
 * Supported embedding providers and their default models.
 */
export const SUPPORTED_EMBEDDING_PROVIDERS: Record<
  EmbeddingProvider,
  { label: string; defaultModel: string; models: string[] }
> = {
  openai: {
    label: "OpenAI",
    defaultModel: "text-embedding-3-small",
    models: [
      "text-embedding-3-small",
      "text-embedding-3-large",
      "text-embedding-ada-002",
    ],
  },
  ollama: {
    label: "Ollama (local)",
    defaultModel: "nomic-embed-text",
    models: ["nomic-embed-text", "mxbai-embed-large", "all-minilm"],
  },
};
