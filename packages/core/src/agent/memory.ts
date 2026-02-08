import {
  BaseMessage,
  HumanMessage,
  AIMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";

// ============================================
// Conversation Memory
// ============================================

export interface MemoryOptions {
  /**
   * Maximum number of message pairs (human + AI) to keep in history.
   * Older pairs are dropped first. System message is always preserved.
   * @default 20
   */
  windowSize?: number;

  /**
   * Maximum total characters across all messages.
   * A rough proxy for token limits (~4 chars ≈ 1 token).
   * When exceeded, oldest messages are dropped.
   * @default 32000 (~8k tokens)
   */
  maxCharacters?: number;

  /**
   * System message to always keep at the start of the conversation.
   */
  systemMessage?: string;
}

/**
 * Manages conversational memory for the RAG agent.
 *
 * Maintains a sliding window of messages with automatic truncation
 * to stay within context window limits. The system message is always
 * preserved at the front.
 *
 * @example
 * ```ts
 * const memory = new ConversationMemory({
 *   windowSize: 10,
 *   systemMessage: "You are a helpful RAG assistant.",
 * });
 *
 * memory.addUserMessage("What is TypeScript?");
 * memory.addAIMessage("TypeScript is a typed superset of JavaScript.");
 *
 * const messages = memory.getMessages();
 * // [SystemMessage, HumanMessage, AIMessage]
 * ```
 */
export class ConversationMemory {
  private messages: BaseMessage[] = [];
  private systemMessage: SystemMessage | null = null;
  private readonly windowSize: number;
  private readonly maxCharacters: number;

  constructor(options: MemoryOptions = {}) {
    this.windowSize = options.windowSize ?? 20;
    this.maxCharacters = options.maxCharacters ?? 32_000;

    if (options.systemMessage) {
      this.systemMessage = new SystemMessage(options.systemMessage);
    }
  }

  // ----------------------------------------
  // Add messages
  // ----------------------------------------

  /** Add a user (human) message to the conversation */
  addUserMessage(content: string): void {
    this.messages.push(new HumanMessage(content));
    this.truncate();
  }

  /** Add an AI (assistant) message to the conversation */
  addAIMessage(content: string): void {
    this.messages.push(new AIMessage(content));
    this.truncate();
  }

  /** Add a tool result message */
  addToolMessage(content: string, toolCallId: string): void {
    this.messages.push(
      new ToolMessage({
        content,
        tool_call_id: toolCallId,
      }),
    );
    this.truncate();
  }

  /** Add any LangChain BaseMessage directly */
  addMessage(message: BaseMessage): void {
    this.messages.push(message);
    this.truncate();
  }

  /** Add multiple messages at once (e.g., from agent execution) */
  addMessages(messages: BaseMessage[]): void {
    this.messages.push(...messages);
    this.truncate();
  }

  // ----------------------------------------
  // Retrieve messages
  // ----------------------------------------

  /**
   * Returns the full message list for the LLM, including the system message.
   * Messages are automatically truncated to fit within the configured limits.
   */
  getMessages(): BaseMessage[] {
    const result: BaseMessage[] = [];

    if (this.systemMessage) {
      result.push(this.systemMessage);
    }

    result.push(...this.messages);
    return result;
  }

  /**
   * Returns only the conversation messages (no system message).
   * Useful for displaying chat history in the UI.
   */
  getConversationMessages(): BaseMessage[] {
    return [...this.messages];
  }

  /**
   * Returns the last N messages from the conversation.
   */
  getLastMessages(count: number): BaseMessage[] {
    return this.messages.slice(-count);
  }

  // ----------------------------------------
  // State management
  // ----------------------------------------

  /** Returns the total number of conversation messages (excluding system) */
  get length(): number {
    return this.messages.length;
  }

  /** Returns total character count across all messages */
  get totalCharacters(): number {
    return this.calculateCharCount(this.messages);
  }

  /** Clears all conversation messages. System message is preserved. */
  clear(): void {
    this.messages = [];
  }

  /** Updates the system message */
  setSystemMessage(content: string): void {
    this.systemMessage = new SystemMessage(content);
  }

  /** Returns the current system message content, or null */
  getSystemMessage(): string | null {
    return this.systemMessage
      ? (this.systemMessage.content as string)
      : null;
  }

  // ----------------------------------------
  // Serialization (for persistence)
  // ----------------------------------------

  /**
   * Serializes the memory to a plain JSON-safe object.
   * Useful for saving to a database or file.
   */
  toJSON(): SerializedMemory {
    return {
      systemMessage: this.systemMessage
        ? (this.systemMessage.content as string)
        : null,
      messages: this.messages.map((msg) => ({
        type: msg._getType(),
        content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
        ...(msg._getType() === "tool" && {
          toolCallId: (msg as ToolMessage).tool_call_id,
        }),
      })),
    };
  }

  /**
   * Restores memory from a serialized object.
   *
   * @example
   * ```ts
   * const memory = new ConversationMemory();
   * const saved = JSON.parse(fs.readFileSync("memory.json", "utf-8"));
   * memory.fromJSON(saved);
   * ```
   */
  fromJSON(data: SerializedMemory): void {
    if (data.systemMessage) {
      this.systemMessage = new SystemMessage(data.systemMessage);
    }

    this.messages = data.messages.map((msg) => {
      switch (msg.type) {
        case "human":
          return new HumanMessage(msg.content);
        case "ai":
          return new AIMessage(msg.content);
        case "tool":
          return new ToolMessage({
            content: msg.content,
            tool_call_id: msg.toolCallId ?? "unknown",
          });
        case "system":
          return new SystemMessage(msg.content);
        default:
          return new HumanMessage(msg.content);
      }
    });

    this.truncate();
  }

  // ----------------------------------------
  // Truncation logic
  // ----------------------------------------

  /**
   * Trims messages to fit within both `windowSize` and `maxCharacters`.
   * Oldest non-system messages are dropped first.
   * Tool messages are kept with their associated AI messages.
   */
  private truncate(): void {
    // 1. Window-based truncation: count human-AI pairs
    this.truncateByWindow();

    // 2. Character-based truncation
    this.truncateByCharacters();
  }

  private truncateByWindow(): void {
    // Count human messages (each represents a "turn")
    let humanCount = 0;
    for (const msg of this.messages) {
      if (msg._getType() === "human") humanCount++;
    }

    // If within limit, nothing to do
    if (humanCount <= this.windowSize) return;

    // Remove oldest turns until within limit
    const turnsToRemove = humanCount - this.windowSize;
    let removed = 0;

    while (removed < turnsToRemove && this.messages.length > 0) {
      const first = this.messages[0];
      if (first._getType() === "human") {
        removed++;
      }
      this.messages.shift();

      // Also remove following non-human messages (AI response, tool calls)
      // that belong to the same turn
      if (removed <= turnsToRemove) {
        while (
          this.messages.length > 0 &&
          this.messages[0]._getType() !== "human"
        ) {
          this.messages.shift();
        }
      }
    }
  }

  private truncateByCharacters(): void {
    while (
      this.messages.length > 0 &&
      this.calculateCharCount(this.messages) > this.maxCharacters
    ) {
      // Remove the oldest message
      this.messages.shift();

      // If we removed a human message, also remove following non-human
      // messages that belong to the same turn
      while (
        this.messages.length > 0 &&
        this.messages[0]._getType() !== "human" &&
        this.messages[0]._getType() !== "system"
      ) {
        this.messages.shift();
      }
    }
  }

  private calculateCharCount(messages: BaseMessage[]): number {
    let total = 0;
    if (this.systemMessage) {
      total += (this.systemMessage.content as string).length;
    }
    for (const msg of messages) {
      total += typeof msg.content === "string"
        ? msg.content.length
        : JSON.stringify(msg.content).length;
    }
    return total;
  }
}

// ============================================
// Types
// ============================================

export interface SerializedMemory {
  systemMessage: string | null;
  messages: Array<{
    type: string;
    content: string;
    toolCallId?: string;
  }>;
}
