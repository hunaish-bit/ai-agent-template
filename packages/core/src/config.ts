import { z } from "zod";
import dotenv from "dotenv";
import { resolve } from "path";
import { existsSync } from "fs";

// ============================================
// Environment variable schema
// ============================================

const LLMProviderSchema = z.enum(["openai", "anthropic", "google"]);
const EmbeddingProviderSchema = z.enum(["openai", "ollama"]);
const RAGSearchTypeSchema = z.enum(["similarity", "mmr"]);

const AgentConfigSchema = z.object({
  // --- LLM ---
  llm: z.object({
    provider: LLMProviderSchema.default("openai"),
    apiKey: z.string().min(1, "LLM_API_KEY is required"),
    model: z.string().default("gpt-4o"),
    temperature: z.coerce.number().min(0).max(2).default(0.7),
  }),

  // --- Embeddings ---
  embedding: z.object({
    provider: EmbeddingProviderSchema.default("openai"),
    model: z.string().default("text-embedding-3-small"),
    apiKey: z.string().optional(),
  }),

  // --- Vector Store (ChromaDB) ---
  chroma: z.object({
    url: z.string().url().default("http://localhost:8000"),
    collection: z.string().default("default"),
  }),

  // --- RAG Pipeline ---
  rag: z.object({
    chunkSize: z.coerce.number().int().positive().default(1000),
    chunkOverlap: z.coerce.number().int().nonnegative().default(200),
    topK: z.coerce.number().int().positive().default(5),
    searchType: RAGSearchTypeSchema.default("similarity"),
  }),

  // --- Agent ---
  agent: z.object({
    maxIterations: z.coerce.number().int().positive().default(10),
  }),

  // --- API Server ---
  api: z.object({
    port: z.coerce.number().int().positive().default(3001),
    host: z.string().default("localhost"),
  }),
});

// ============================================
// Types
// ============================================

export type AgentConfig = z.infer<typeof AgentConfigSchema>;
export type LLMProvider = z.infer<typeof LLMProviderSchema>;
export type EmbeddingProvider = z.infer<typeof EmbeddingProviderSchema>;
export type RAGSearchType = z.infer<typeof RAGSearchTypeSchema>;

// ============================================
// Load config from environment
// ============================================

/**
 * Maps environment variables to the structured config schema.
 * Reads from process.env after loading .env file.
 */
function envToRawConfig(): Record<string, unknown> {
  return {
    llm: {
      provider: process.env.LLM_PROVIDER,
      apiKey: process.env.LLM_API_KEY,
      model: process.env.LLM_MODEL,
      temperature: process.env.TEMPERATURE,
    },
    embedding: {
      provider: process.env.EMBEDDING_PROVIDER,
      model: process.env.EMBEDDING_MODEL,
      apiKey: process.env.EMBEDDING_API_KEY || process.env.LLM_API_KEY,
    },
    chroma: {
      url: process.env.CHROMA_URL,
      collection: process.env.CHROMA_COLLECTION,
    },
    rag: {
      chunkSize: process.env.RAG_CHUNK_SIZE,
      chunkOverlap: process.env.RAG_CHUNK_OVERLAP,
      topK: process.env.RAG_TOP_K,
      searchType: process.env.RAG_SEARCH_TYPE,
    },
    agent: {
      maxIterations: process.env.MAX_ITERATIONS,
    },
    api: {
      port: process.env.API_PORT,
      host: process.env.API_HOST,
    },
  };
}

/**
 * Strips `undefined` values so Zod defaults can kick in.
 */
function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      result[key] = stripUndefined(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Walks up from cwd to find the nearest `.env` file (monorepo-friendly).
 */
function findEnvFile(): string {
  let dir = process.cwd();
  while (true) {
    const candidate = resolve(dir, ".env");
    if (existsSync(candidate)) return candidate;
    const parent = resolve(dir, "..");
    if (parent === dir) break; // reached filesystem root
    dir = parent;
  }
  // Fallback — let dotenv handle a missing file gracefully
  return resolve(process.cwd(), ".env");
}

/**
 * Loads and validates the agent configuration from environment variables.
 *
 * @param envPath - Optional path to a .env file. Defaults to `.env` in the
 *                  workspace root (2 levels up from packages/core).
 * @returns A fully validated and typed `AgentConfig` object.
 * @throws If required env vars are missing or invalid.
 *
 * @example
 * ```ts
 * import { loadConfig } from "@ai-agent/core";
 *
 * const config = loadConfig();
 * console.log(config.llm.provider); // "openai"
 * console.log(config.rag.topK);     // 5
 * ```
 */
export function loadConfig(envPath?: string): AgentConfig {
  // Load .env file — search upward from cwd to find .env in workspace root
  const resolvedPath = envPath ?? findEnvFile();
  dotenv.config({ path: resolvedPath });

  const raw = stripUndefined(envToRawConfig());
  const result = AgentConfigSchema.safeParse(raw);

  if (!result.success) {
    const errors = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `Invalid configuration:\n${errors}\n\nCheck your .env file or environment variables. See .env.example for reference.`,
    );
  }

  return result.data;
}

/**
 * Creates a partial config by merging overrides on top of env-loaded config.
 * Useful for tests or CLI flags that override specific values.
 *
 * @example
 * ```ts
 * const config = loadConfigWithOverrides({
 *   llm: { model: "gpt-3.5-turbo" },
 *   rag: { topK: 10 },
 * });
 * ```
 */
export function loadConfigWithOverrides(
  overrides: Partial<Record<string, unknown>>,
  envPath?: string,
): AgentConfig {
  const resolvedPath = envPath ?? findEnvFile();
  dotenv.config({ path: resolvedPath });

  const raw = stripUndefined(envToRawConfig());
  const merged = deepMerge(raw, overrides);
  const result = AgentConfigSchema.safeParse(merged);

  if (!result.success) {
    const errors = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new Error(`Invalid configuration:\n${errors}`);
  }

  return result.data;
}

/**
 * Deep merge two objects. Source values override target values.
 */
function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      typeof result[key] === "object" &&
      result[key] !== null
    ) {
      result[key] = deepMerge(
        result[key] as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}
