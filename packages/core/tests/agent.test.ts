import { describe, it, expect, vi } from "vitest";
import { FakeToolCallingModel, DynamicStructuredTool } from "langchain";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { z } from "zod";

import { createAgent, type CreateAgentOptions, type RAGAgent } from "../src/agent/agent.js";
import { ConversationMemory } from "../src/agent/memory.js";
import { processAgentStream, type AgentStreamEvent } from "../src/agent/callbacks.js";
import type { AgentConfig } from "../src/config.js";

// ============================================
// Test helpers
// ============================================

function makeConfig(): AgentConfig {
  return {
    llm: {
      provider: "openai",
      apiKey: "sk-test",
      model: "gpt-4o",
      temperature: 0.7,
    },
    embedding: {
      provider: "openai",
      model: "text-embedding-3-small",
      apiKey: "sk-test",
    },
    chroma: {
      url: "http://localhost:8000",
      collection: "test",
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

function createSimpleTool() {
  return new DynamicStructuredTool({
    name: "echo",
    description: "Echoes the input back",
    schema: z.object({ text: z.string() }),
    func: async ({ text }) => `Echo: ${text}`,
  });
}

// ============================================
// Agent creation
// ============================================

describe("createAgent", () => {
  it("should create a RAG agent with custom tools and LLM", async () => {
    const llm = new FakeToolCallingModel({
      responses: ["Hello! I'm the RAG agent."],
    });

    const tools = [createSimpleTool()];
    const config = makeConfig();

    const agent = await createAgent({
      config,
      llm,
      tools,
      enableRAG: false,
    });

    expect(agent).toBeDefined();
    expect(agent.llm).toBe(llm);
    expect(agent.tools).toEqual(tools);
    expect(agent.memory).toBeInstanceOf(ConversationMemory);
  });

  it("should use provided memory instance", async () => {
    const memory = new ConversationMemory({
      systemMessage: "Custom system prompt",
    });

    const llm = new FakeToolCallingModel({ responses: ["hi"] });

    const agent = await createAgent({
      config: makeConfig(),
      llm,
      tools: [],
      memory,
      enableRAG: false,
    });

    expect(agent.memory).toBe(memory);
  });
});

// ============================================
// Agent invoke
// ============================================

describe("agent.invoke", () => {
  it("should invoke the agent and return a response", async () => {
    const llm = new FakeToolCallingModel({
      responses: ["TypeScript is a typed superset of JavaScript."],
    });

    const agent = await createAgent({
      config: makeConfig(),
      llm,
      tools: [],
      enableRAG: false,
    });

    const response = await agent.invoke("What is TypeScript?");

    expect(response.output).toContain("TypeScript");
    expect(response.messages.length).toBeGreaterThan(0);
  });

  it("should maintain conversation history in memory", async () => {
    const llm = new FakeToolCallingModel({
      responses: ["Answer 1", "Answer 2"],
    });

    const agent = await createAgent({
      config: makeConfig(),
      llm,
      tools: [],
      enableRAG: false,
    });

    await agent.invoke("Question 1");
    expect(agent.memory.length).toBeGreaterThanOrEqual(2); // human + ai

    await agent.invoke("Question 2");
    expect(agent.memory.length).toBeGreaterThanOrEqual(4); // 2 human + 2 ai
  });
});

// ============================================
// processAgentStream
// ============================================

describe("processAgentStream", () => {
  it("should emit agent_start and agent_end events", async () => {
    const events: AgentStreamEvent[] = [];

    // Mock stream with a simple token event
    async function* mockStream() {
      yield {
        event: "on_chat_model_stream",
        data: { chunk: { content: "Hello" } },
      };
    }

    await processAgentStream(mockStream(), (e) => events.push(e));

    expect(events[0].type).toBe("agent_start");
    expect(events[events.length - 1].type).toBe("agent_end");
  });

  it("should emit token events for chat model streaming", async () => {
    const events: AgentStreamEvent[] = [];

    async function* mockStream() {
      yield {
        event: "on_chat_model_stream",
        data: { chunk: { content: "Hello " } },
      };
      yield {
        event: "on_chat_model_stream",
        data: { chunk: { content: "world" } },
      };
    }

    const output = await processAgentStream(mockStream(), (e) => events.push(e));

    const tokenEvents = events.filter((e) => e.type === "token");
    expect(tokenEvents).toHaveLength(2);
    expect((tokenEvents[0] as any).content).toBe("Hello ");
    expect((tokenEvents[1] as any).content).toBe("world");
    expect(output).toBe("Hello world");
  });

  it("should emit tool_start and tool_end events", async () => {
    const events: AgentStreamEvent[] = [];

    async function* mockStream() {
      yield {
        event: "on_tool_start",
        name: "calculator",
        data: { input: { expression: "2+2" } },
      };
      yield {
        event: "on_tool_end",
        name: "calculator",
        data: { output: "2+2 = 4" },
      };
      yield {
        event: "on_chat_model_stream",
        data: { chunk: { content: "The answer is 4." } },
      };
    }

    await processAgentStream(mockStream(), (e) => events.push(e));

    const toolStart = events.find((e) => e.type === "tool_start");
    const toolEnd = events.find((e) => e.type === "tool_end");

    expect(toolStart).toBeDefined();
    expect((toolStart as any).name).toBe("calculator");
    expect(toolEnd).toBeDefined();
    expect((toolEnd as any).output).toBe("2+2 = 4");
  });

  it("should extract sources from knowledge_search tool output", async () => {
    const events: AgentStreamEvent[] = [];

    const toolOutput = [
      "Found 2 relevant document(s):",
      "",
      "--- Result 1 ---",
      "Source: guide.pdf (page 3) [chunk 2]",
      "Content: TypeScript adds types to JavaScript.",
      "--- Result 2 ---",
      "Source: manual.txt [chunk 0]",
      "Content: Types help catch errors early.",
    ].join("\n");

    async function* mockStream() {
      yield {
        event: "on_tool_end",
        name: "knowledge_search",
        data: { output: toolOutput },
      };
    }

    await processAgentStream(mockStream(), (e) => events.push(e));

    const sourceEvent = events.find((e) => e.type === "sources");
    expect(sourceEvent).toBeDefined();
    expect((sourceEvent as any).documents).toHaveLength(2);
    expect((sourceEvent as any).documents[0].source).toBe("guide.pdf");
    expect((sourceEvent as any).documents[0].page).toBe(3);
    expect((sourceEvent as any).documents[0].chunkIndex).toBe(2);
  });

  it("should emit error event on stream failure", async () => {
    const events: AgentStreamEvent[] = [];

    async function* mockStream() {
      yield {
        event: "on_chat_model_stream",
        data: { chunk: { content: "partial" } },
      };
      throw new Error("Connection lost");
    }

    await processAgentStream(mockStream(), (e) => events.push(e));

    const errorEvent = events.find((e) => e.type === "error");
    expect(errorEvent).toBeDefined();
    expect((errorEvent as any).message).toBe("Connection lost");
  });
});
