import { describe, it, expect, vi } from "vitest";
import { createLLM, getLLMLabel, SUPPORTED_PROVIDERS } from "../src/llm/factory.js";
import type { AgentConfig } from "../src/config.js";

/**
 * Helper to create a minimal AgentConfig with LLM overrides.
 */
function makeConfig(llmOverrides: Partial<AgentConfig["llm"]> = {}): AgentConfig {
  return {
    llm: {
      provider: "openai",
      apiKey: "sk-test-key",
      model: "gpt-4o",
      temperature: 0.7,
      ...llmOverrides,
    },
    embedding: {
      provider: "openai",
      model: "text-embedding-3-small",
      apiKey: "sk-test-key",
    },
    chroma: {
      url: "http://localhost:8000",
      collection: "default",
    },
    rag: {
      chunkSize: 1000,
      chunkOverlap: 200,
      topK: 5,
      searchType: "similarity",
    },
    agent: { maxIterations: 10 },
    api: { port: 3001, host: "localhost" },
  };
}

describe("createLLM", () => {
  it("should create an OpenAI chat model", async () => {
    const config = makeConfig({ provider: "openai", model: "gpt-4o" });
    const llm = await createLLM(config);

    expect(llm).toBeDefined();
    // ChatOpenAI class name check
    expect(llm.constructor.name).toBe("ChatOpenAI");
  });

  it("should create an Anthropic chat model", async () => {
    const config = makeConfig({ provider: "anthropic", model: "claude-sonnet-4-20250514" });
    const llm = await createLLM(config);

    expect(llm).toBeDefined();
    expect(llm.constructor.name).toBe("ChatAnthropic");
  });

  it("should create a Google chat model", async () => {
    const config = makeConfig({ provider: "google", model: "gemini-pro" });
    const llm = await createLLM(config);

    expect(llm).toBeDefined();
    expect(llm.constructor.name).toBe("ChatGoogleGenerativeAI");
  });
});

describe("getLLMLabel", () => {
  it("should return provider / model string", () => {
    const config = makeConfig({ provider: "openai", model: "gpt-4o" });
    expect(getLLMLabel(config)).toBe("openai / gpt-4o");
  });

  it("should work with anthropic", () => {
    const config = makeConfig({ provider: "anthropic", model: "claude-sonnet-4-20250514" });
    expect(getLLMLabel(config)).toBe("anthropic / claude-sonnet-4-20250514");
  });
});

describe("SUPPORTED_PROVIDERS", () => {
  it("should have all three providers", () => {
    expect(Object.keys(SUPPORTED_PROVIDERS)).toEqual(["openai", "anthropic", "google"]);
  });

  it("should have labels and default models for each", () => {
    for (const [key, provider] of Object.entries(SUPPORTED_PROVIDERS)) {
      expect(provider.label).toBeTruthy();
      expect(provider.defaultModel).toBeTruthy();
      expect(provider.models.length).toBeGreaterThan(0);
      expect(provider.models).toContain(provider.defaultModel);
    }
  });
});
