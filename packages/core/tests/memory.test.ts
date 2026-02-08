import { describe, it, expect } from "vitest";
import { HumanMessage, AIMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { ConversationMemory } from "../src/agent/memory.js";

// ============================================
// Conversation Memory Tests
// ============================================

describe("ConversationMemory", () => {
  describe("basic operations", () => {
    it("should start empty", () => {
      const memory = new ConversationMemory();

      expect(memory.length).toBe(0);
      expect(memory.getMessages()).toEqual([]);
    });

    it("should add and retrieve messages", () => {
      const memory = new ConversationMemory();

      memory.addUserMessage("Hello");
      memory.addAIMessage("Hi there!");

      expect(memory.length).toBe(2);
      const messages = memory.getMessages();
      expect(messages).toHaveLength(2);
      expect(messages[0]).toBeInstanceOf(HumanMessage);
      expect(messages[1]).toBeInstanceOf(AIMessage);
    });

    it("should include system message when set", () => {
      const memory = new ConversationMemory({
        systemMessage: "You are a helpful assistant.",
      });

      memory.addUserMessage("Hello");

      const messages = memory.getMessages();
      expect(messages).toHaveLength(2);
      expect(messages[0]).toBeInstanceOf(SystemMessage);
      expect(messages[0].content).toBe("You are a helpful assistant.");
      expect(messages[1]).toBeInstanceOf(HumanMessage);
    });

    it("should add tool messages", () => {
      const memory = new ConversationMemory();

      memory.addUserMessage("Calculate 2+2");
      memory.addToolMessage("4", "call_123");
      memory.addAIMessage("The result is 4.");

      expect(memory.length).toBe(3);
      const messages = memory.getMessages();
      expect(messages[1]).toBeInstanceOf(ToolMessage);
      expect((messages[1] as ToolMessage).tool_call_id).toBe("call_123");
    });

    it("should add raw BaseMessage objects", () => {
      const memory = new ConversationMemory();

      memory.addMessage(new HumanMessage("direct add"));
      expect(memory.length).toBe(1);
    });

    it("should add multiple messages at once", () => {
      const memory = new ConversationMemory();

      memory.addMessages([
        new HumanMessage("Q1"),
        new AIMessage("A1"),
        new HumanMessage("Q2"),
        new AIMessage("A2"),
      ]);

      expect(memory.length).toBe(4);
    });
  });

  describe("getConversationMessages", () => {
    it("should return messages without system message", () => {
      const memory = new ConversationMemory({
        systemMessage: "System prompt",
      });

      memory.addUserMessage("Hello");
      memory.addAIMessage("Hi!");

      const conv = memory.getConversationMessages();
      expect(conv).toHaveLength(2);
      expect(conv[0]).toBeInstanceOf(HumanMessage);
      // Should not include system message
      expect(conv.some((m) => m instanceof SystemMessage)).toBe(false);
    });
  });

  describe("getLastMessages", () => {
    it("should return last N messages", () => {
      const memory = new ConversationMemory();

      memory.addUserMessage("Q1");
      memory.addAIMessage("A1");
      memory.addUserMessage("Q2");
      memory.addAIMessage("A2");

      const last = memory.getLastMessages(2);
      expect(last).toHaveLength(2);
      expect(last[0].content).toBe("Q2");
      expect(last[1].content).toBe("A2");
    });
  });

  describe("clear", () => {
    it("should clear all conversation messages", () => {
      const memory = new ConversationMemory({
        systemMessage: "System",
      });

      memory.addUserMessage("Hello");
      memory.addAIMessage("Hi!");
      memory.clear();

      expect(memory.length).toBe(0);
      // System message should still be there
      const messages = memory.getMessages();
      expect(messages).toHaveLength(1);
      expect(messages[0]).toBeInstanceOf(SystemMessage);
    });
  });

  describe("system message management", () => {
    it("should update system message", () => {
      const memory = new ConversationMemory({
        systemMessage: "Original",
      });

      memory.setSystemMessage("Updated");
      expect(memory.getSystemMessage()).toBe("Updated");
    });

    it("should return null if no system message", () => {
      const memory = new ConversationMemory();
      expect(memory.getSystemMessage()).toBeNull();
    });
  });

  describe("window-based truncation", () => {
    it("should keep only the last N turns", () => {
      const memory = new ConversationMemory({ windowSize: 2 });

      // Add 4 turns
      memory.addUserMessage("Q1");
      memory.addAIMessage("A1");
      memory.addUserMessage("Q2");
      memory.addAIMessage("A2");
      memory.addUserMessage("Q3");
      memory.addAIMessage("A3");
      memory.addUserMessage("Q4");
      memory.addAIMessage("A4");

      const messages = memory.getMessages();
      // Should only have the last 2 turns (4 messages)
      expect(messages).toHaveLength(4);
      expect(messages[0].content).toBe("Q3");
      expect(messages[1].content).toBe("A3");
      expect(messages[2].content).toBe("Q4");
      expect(messages[3].content).toBe("A4");
    });

    it("should preserve tool messages within a turn", () => {
      const memory = new ConversationMemory({ windowSize: 1 });

      // Turn 1
      memory.addUserMessage("Q1");
      memory.addAIMessage("A1");
      // Turn 2 (with tool call)
      memory.addUserMessage("Calculate something");
      memory.addToolMessage("42", "call_1");
      memory.addAIMessage("The answer is 42");

      const messages = memory.getMessages();
      // Should have turn 2: human + tool + ai
      expect(messages[0].content).toBe("Calculate something");
      expect(messages[1]).toBeInstanceOf(ToolMessage);
      expect(messages[2].content).toBe("The answer is 42");
    });
  });

  describe("character-based truncation", () => {
    it("should truncate when exceeding maxCharacters", () => {
      const memory = new ConversationMemory({ maxCharacters: 50 });

      memory.addUserMessage("A".repeat(20));
      memory.addAIMessage("B".repeat(20));
      memory.addUserMessage("C".repeat(20));
      memory.addAIMessage("D".repeat(20));

      // Total would be 80 chars, should truncate to fit under 50
      expect(memory.totalCharacters).toBeLessThanOrEqual(50);
      expect(memory.length).toBeLessThan(4);
    });
  });

  describe("serialization", () => {
    it("should serialize to JSON", () => {
      const memory = new ConversationMemory({
        systemMessage: "You are helpful.",
      });

      memory.addUserMessage("Hello");
      memory.addAIMessage("Hi!");

      const json = memory.toJSON();

      expect(json.systemMessage).toBe("You are helpful.");
      expect(json.messages).toHaveLength(2);
      expect(json.messages[0]).toEqual({
        type: "human",
        content: "Hello",
      });
      expect(json.messages[1]).toEqual({
        type: "ai",
        content: "Hi!",
      });
    });

    it("should serialize tool messages with toolCallId", () => {
      const memory = new ConversationMemory();

      memory.addToolMessage("result", "call_abc");

      const json = memory.toJSON();
      expect(json.messages[0].type).toBe("tool");
      expect(json.messages[0].toolCallId).toBe("call_abc");
    });

    it("should restore from JSON", () => {
      const memory = new ConversationMemory();

      memory.fromJSON({
        systemMessage: "Restored system",
        messages: [
          { type: "human", content: "Q1" },
          { type: "ai", content: "A1" },
          { type: "tool", content: "result", toolCallId: "call_1" },
        ],
      });

      expect(memory.getSystemMessage()).toBe("Restored system");
      expect(memory.length).toBe(3);

      const messages = memory.getMessages();
      expect(messages[0]).toBeInstanceOf(SystemMessage);
      expect(messages[1]).toBeInstanceOf(HumanMessage);
      expect(messages[2]).toBeInstanceOf(AIMessage);
      expect(messages[3]).toBeInstanceOf(ToolMessage);
    });

    it("should roundtrip serialize and restore", () => {
      const original = new ConversationMemory({
        systemMessage: "System prompt",
      });

      original.addUserMessage("Hello");
      original.addAIMessage("World");
      original.addUserMessage("Follow up");
      original.addAIMessage("Response");

      const json = original.toJSON();
      const restored = new ConversationMemory();
      restored.fromJSON(json);

      expect(restored.getSystemMessage()).toBe("System prompt");
      expect(restored.length).toBe(original.length);
      expect(restored.getMessages().length).toBe(
        original.getMessages().length,
      );
    });
  });

  describe("totalCharacters", () => {
    it("should count characters across all messages", () => {
      const memory = new ConversationMemory({
        systemMessage: "Hi", // 2 chars
      });

      memory.addUserMessage("Hello"); // 5 chars
      memory.addAIMessage("World"); // 5 chars

      // system (2) + human (5) + ai (5) = 12
      expect(memory.totalCharacters).toBe(12);
    });
  });
});
