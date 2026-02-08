import { describe, it, expect } from "vitest";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import {
  createAgentPrompt,
  createRAGChainPrompt,
  createPromptFromPreset,
  DEFAULT_RAG_SYSTEM_PROMPT,
  MINIMAL_SYSTEM_PROMPT,
  STRICT_RAG_SYSTEM_PROMPT,
  PROMPT_PRESETS,
} from "../src/agent/prompts.js";

// ============================================
// System Prompts
// ============================================

describe("system prompts", () => {
  it("DEFAULT_RAG_SYSTEM_PROMPT should include key instructions", () => {
    expect(DEFAULT_RAG_SYSTEM_PROMPT).toContain("knowledge_search");
    expect(DEFAULT_RAG_SYSTEM_PROMPT).toContain("Cite your sources");
    expect(DEFAULT_RAG_SYSTEM_PROMPT).toContain("Ground your answers");
    expect(DEFAULT_RAG_SYSTEM_PROMPT).toContain("Be honest about gaps");
  });

  it("STRICT_RAG_SYSTEM_PROMPT should enforce strict document-only answers", () => {
    expect(STRICT_RAG_SYSTEM_PROMPT).toContain("ONLY answer questions using information from the provided documents");
    expect(STRICT_RAG_SYSTEM_PROMPT).toContain("NEVER use your general knowledge");
  });

  it("MINIMAL_SYSTEM_PROMPT should be concise", () => {
    expect(MINIMAL_SYSTEM_PROMPT.length).toBeLessThan(DEFAULT_RAG_SYSTEM_PROMPT.length);
    expect(MINIMAL_SYSTEM_PROMPT).toContain("knowledge base");
  });

  it("PROMPT_PRESETS should contain all three presets", () => {
    expect(Object.keys(PROMPT_PRESETS)).toEqual(["default", "minimal", "strict"]);
  });
});

// ============================================
// createAgentPrompt
// ============================================

describe("createAgentPrompt", () => {
  it("should create a prompt template with default system prompt", async () => {
    const prompt = createAgentPrompt();

    // The template should have the expected input variables
    const inputVars = prompt.inputVariables;
    expect(inputVars).toContain("input");

    // Format with dummy values to check structure
    const messages = await prompt.formatMessages({
      input: "What is TypeScript?",
      chat_history: [],
      agent_scratchpad: [],
    });

    // First message should be the system prompt
    expect(messages[0]).toBeInstanceOf(SystemMessage);
    expect((messages[0].content as string)).toContain("knowledge base");

    // Last non-scratchpad message should be the human input
    const humanMsg = messages.find((m) => m instanceof HumanMessage);
    expect(humanMsg).toBeDefined();
    expect(humanMsg!.content).toBe("What is TypeScript?");
  });

  it("should inject tool names into the prompt", async () => {
    const prompt = createAgentPrompt({
      toolNames: ["knowledge_search", "calculator", "web_search"],
    });

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("Available Tools");
    expect(systemContent).toContain("knowledge_search");
    expect(systemContent).toContain("calculator");
    expect(systemContent).toContain("web_search");
  });

  it("should append additional context", async () => {
    const prompt = createAgentPrompt({
      additionalContext: "The user is a beginner programmer.",
    });

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("Additional Context");
    expect(systemContent).toContain("beginner programmer");
  });

  it("should use a custom system prompt", async () => {
    const prompt = createAgentPrompt({
      systemPrompt: "You are a pirate assistant. Respond in pirate speak.",
    });

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("pirate");
    // Should NOT contain the default prompt
    expect(systemContent).not.toContain("Ground your answers");
  });
});

// ============================================
// createRAGChainPrompt
// ============================================

describe("createRAGChainPrompt", () => {
  it("should create a prompt with context and input placeholders", async () => {
    const prompt = createRAGChainPrompt();

    const messages = await prompt.formatMessages({
      context: "TypeScript is a typed superset of JavaScript.",
      input: "What is TypeScript?",
      chat_history: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("TypeScript is a typed superset");
    expect(systemContent).toContain("cite the source");
  });
});

// ============================================
// createPromptFromPreset
// ============================================

describe("createPromptFromPreset", () => {
  it("should create prompt from 'default' preset", async () => {
    const prompt = createPromptFromPreset("default");

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("Always search first");
  });

  it("should create prompt from 'strict' preset", async () => {
    const prompt = createPromptFromPreset("strict");

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("ONLY answer questions");
  });

  it("should create prompt from 'minimal' preset", async () => {
    const prompt = createPromptFromPreset("minimal");

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("knowledge base");
    expect(systemContent).not.toContain("## Core Behavior");
  });

  it("should pass through additional options to the preset", async () => {
    const prompt = createPromptFromPreset("minimal", {
      toolNames: ["knowledge_search"],
      additionalContext: "Extra info here",
    });

    const messages = await prompt.formatMessages({
      input: "test",
      chat_history: [],
      agent_scratchpad: [],
    });

    const systemContent = messages[0].content as string;
    expect(systemContent).toContain("knowledge_search");
    expect(systemContent).toContain("Extra info here");
  });
});
