import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    // Clear relevant env vars before each test
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_MODEL;
    delete process.env.TEMPERATURE;
    delete process.env.EMBEDDING_PROVIDER;
    delete process.env.EMBEDDING_MODEL;
    delete process.env.EMBEDDING_API_KEY;
    delete process.env.CHROMA_URL;
    delete process.env.CHROMA_COLLECTION;
    delete process.env.RAG_CHUNK_SIZE;
    delete process.env.RAG_CHUNK_OVERLAP;
    delete process.env.RAG_TOP_K;
    delete process.env.RAG_SEARCH_TYPE;
    delete process.env.MAX_ITERATIONS;
    delete process.env.API_PORT;
    delete process.env.API_HOST;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("should load config with all defaults when only API key is set", () => {
    process.env.LLM_API_KEY = "sk-test-key-123";

    const config = loadConfig();

    // LLM defaults
    expect(config.llm.provider).toBe("openai");
    expect(config.llm.apiKey).toBe("sk-test-key-123");
    expect(config.llm.model).toBe("gpt-4o");
    expect(config.llm.temperature).toBe(0.7);

    // Embedding defaults (falls back to LLM_API_KEY)
    expect(config.embedding.provider).toBe("openai");
    expect(config.embedding.model).toBe("text-embedding-3-small");
    expect(config.embedding.apiKey).toBe("sk-test-key-123");

    // ChromaDB defaults
    expect(config.chroma.url).toBe("http://localhost:8000");
    expect(config.chroma.collection).toBe("default");

    // RAG defaults
    expect(config.rag.chunkSize).toBe(1000);
    expect(config.rag.chunkOverlap).toBe(200);
    expect(config.rag.topK).toBe(5);
    expect(config.rag.searchType).toBe("similarity");

    // Agent defaults
    expect(config.agent.maxIterations).toBe(10);

    // API defaults
    expect(config.api.port).toBe(3001);
    expect(config.api.host).toBe("localhost");
  });

  it("should load custom values from env vars", () => {
    process.env.LLM_PROVIDER = "anthropic";
    process.env.LLM_API_KEY = "sk-ant-test-key";
    process.env.LLM_MODEL = "claude-3-opus";
    process.env.TEMPERATURE = "0.3";
    process.env.EMBEDDING_PROVIDER = "ollama";
    process.env.EMBEDDING_MODEL = "nomic-embed-text";
    process.env.CHROMA_COLLECTION = "my-docs";
    process.env.RAG_CHUNK_SIZE = "500";
    process.env.RAG_TOP_K = "10";
    process.env.RAG_SEARCH_TYPE = "mmr";
    process.env.MAX_ITERATIONS = "5";
    process.env.API_PORT = "4000";

    const config = loadConfig();

    expect(config.llm.provider).toBe("anthropic");
    expect(config.llm.model).toBe("claude-3-opus");
    expect(config.llm.temperature).toBe(0.3);
    expect(config.embedding.provider).toBe("ollama");
    expect(config.embedding.model).toBe("nomic-embed-text");
    expect(config.chroma.collection).toBe("my-docs");
    expect(config.rag.chunkSize).toBe(500);
    expect(config.rag.topK).toBe(10);
    expect(config.rag.searchType).toBe("mmr");
    expect(config.agent.maxIterations).toBe(5);
    expect(config.api.port).toBe(4000);
  });

  it("should throw on missing required LLM_API_KEY", () => {
    expect(() => loadConfig()).toThrow("Invalid configuration");
    expect(() => loadConfig()).toThrow("llm.apiKey");
  });

  it("should throw on invalid provider", () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.LLM_PROVIDER = "invalid-provider";

    expect(() => loadConfig()).toThrow("Invalid configuration");
  });

  it("should throw on invalid temperature range", () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.TEMPERATURE = "5";

    expect(() => loadConfig()).toThrow("Invalid configuration");
  });

  it("should coerce string numbers from env vars", () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.TEMPERATURE = "1.5";
    process.env.RAG_CHUNK_SIZE = "2000";
    process.env.API_PORT = "8080";

    const config = loadConfig();

    expect(config.llm.temperature).toBe(1.5);
    expect(typeof config.llm.temperature).toBe("number");
    expect(config.rag.chunkSize).toBe(2000);
    expect(typeof config.rag.chunkSize).toBe("number");
    expect(config.api.port).toBe(8080);
    expect(typeof config.api.port).toBe("number");
  });

  it("should use EMBEDDING_API_KEY when provided separately", () => {
    process.env.LLM_API_KEY = "sk-llm-key";
    process.env.EMBEDDING_API_KEY = "sk-embed-key";

    const config = loadConfig();

    expect(config.llm.apiKey).toBe("sk-llm-key");
    expect(config.embedding.apiKey).toBe("sk-embed-key");
  });
});
