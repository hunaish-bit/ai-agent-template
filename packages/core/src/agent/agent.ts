import { createAgent as langchainCreateAgent } from "langchain";
import { HumanMessage, SystemMessage, type BaseMessage } from "@langchain/core/messages";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { StructuredToolInterface } from "@langchain/core/tools";

import type { AgentConfig } from "../config.js";
import { createLLM } from "../llm/factory.js";
import { createEmbeddings } from "../rag/embeddings.js";
import { createVectorStore, getRetriever } from "../rag/vectorstore.js";
import { getTools } from "../tools/index.js";
import { ConversationMemory } from "./memory.js";
import { DEFAULT_RAG_SYSTEM_PROMPT } from "./prompts.js";
import {
  processAgentStream,
  type StreamEventHandler,
  type AgentStreamEvent,
} from "./callbacks.js";

// ============================================
// Types
// ============================================

export interface CreateAgentOptions {
  /** Agent configuration (from loadConfig()) */
  config: AgentConfig;

  /** Custom system prompt (defaults to DEFAULT_RAG_SYSTEM_PROMPT) */
  systemPrompt?: string;

  /** Pre-created LLM instance (if not provided, created from config) */
  llm?: BaseChatModel;

  /** Pre-created tools array (if not provided, created from config with RAG) */
  tools?: StructuredToolInterface[];

  /** Conversation memory instance (if not provided, a new one is created) */
  memory?: ConversationMemory;

  /** Whether to initialize RAG (vector store + retriever). Default: true */
  enableRAG?: boolean;

  /** Additional tool options */
  toolOptions?: {
    enableCalculator?: boolean;
    enableWebSearch?: boolean;
  };
}

export interface RAGAgent {
  /** The underlying LangChain ReactAgent */
  agent: any;

  /** The LLM instance */
  llm: BaseChatModel;

  /** The tools available to the agent */
  tools: StructuredToolInterface[];

  /** Conversation memory */
  memory: ConversationMemory;

  /** Invoke the agent with a message and get the full response */
  invoke: (input: string) => Promise<AgentResponse>;

  /** Stream the agent's response with real-time events */
  stream: (input: string, onEvent: StreamEventHandler) => Promise<AgentResponse>;
}

export interface AgentResponse {
  /** The agent's final text response */
  output: string;

  /** Source documents referenced in the response */
  sources: Array<{
    content: string;
    source: string;
    page?: number;
    chunkIndex?: number;
  }>;

  /** Messages exchanged during this interaction */
  messages: BaseMessage[];
}

// ============================================
// Agent Factory
// ============================================

/**
 * Creates a fully configured RAG agent ready for use.
 *
 * This is the main entry point for setting up the agent. It:
 * 1. Creates the LLM from config (or uses a provided one)
 * 2. Initializes the vector store and retriever (if RAG enabled)
 * 3. Registers all tools (knowledge search, calculator, etc.)
 * 4. Creates the ReactAgent with tool-calling capabilities
 * 5. Sets up conversation memory
 *
 * @example
 * ```ts
 * import { loadConfig, createAgent } from "@ai-agent/core";
 *
 * const config = loadConfig();
 * const agent = await createAgent({ config });
 *
 * // Simple invoke
 * const response = await agent.invoke("What is TypeScript?");
 * console.log(response.output);
 *
 * // Streaming
 * await agent.stream("Explain RAG", (event) => {
 *   if (event.type === "token") process.stdout.write(event.content);
 * });
 * ```
 */
export async function createAgent(options: CreateAgentOptions): Promise<RAGAgent> {
  const {
    config,
    systemPrompt = DEFAULT_RAG_SYSTEM_PROMPT,
    enableRAG = true,
    toolOptions = {},
  } = options;

  // 1. LLM
  const llm = options.llm ?? (await createLLM(config));

  // 2. Tools (with optional RAG retriever)
  let tools: StructuredToolInterface[];

  if (options.tools) {
    tools = options.tools;
  } else {
    let retriever;
    if (enableRAG) {
      const embeddings = await createEmbeddings(config);
      const vectorStore = await createVectorStore(config, embeddings);
      retriever = getRetriever(vectorStore, config);
    }

    tools = getTools({
      retriever,
      enable: {
        knowledgeSearch: enableRAG,
        calculator: toolOptions.enableCalculator ?? true,
        webSearch: toolOptions.enableWebSearch ?? true,
      },
    });
  }

  // 3. Memory
  const memory = options.memory ?? new ConversationMemory({ systemMessage: systemPrompt });

  // 4. Create the ReactAgent
  const agent = langchainCreateAgent({
    model: llm,
    tools,
    messageModifier: new SystemMessage(systemPrompt),
  });

  // 5. Build the RAGAgent wrapper
  return buildRAGAgent(agent, llm, tools, memory, config);
}

// ============================================
// Agent wrapper
// ============================================

function buildRAGAgent(
  agent: any,
  llm: BaseChatModel,
  tools: StructuredToolInterface[],
  memory: ConversationMemory,
  config: AgentConfig,
): RAGAgent {
  return {
    agent,
    llm,
    tools,
    memory,

    async invoke(input: string): Promise<AgentResponse> {
      // Add user message to memory
      memory.addUserMessage(input);

      // Build input messages from memory
      const messages = memory.getMessages();

      // Invoke the agent
      const result = await agent.invoke(
        { messages },
        { recursionLimit: config.agent.maxIterations * 2 },
      );

      // Extract the final AI message
      const resultMessages: BaseMessage[] = result.messages ?? [];
      const lastAIMessage = [...resultMessages]
        .reverse()
        .find((m: BaseMessage) => m._getType() === "ai");

      // Handle content as string or array of content blocks (Anthropic format)
      const output = extractTextFromContent(lastAIMessage?.content);

      // Add AI response to memory
      if (output) {
        memory.addAIMessage(output);
      }

      // Extract sources from tool calls
      const sources = extractSourcesFromMessages(resultMessages);

      return { output, sources, messages: resultMessages };
    },

    async stream(input: string, onEvent: StreamEventHandler): Promise<AgentResponse> {
      // Add user message to memory
      memory.addUserMessage(input);

      // Build input messages from memory
      const messages = memory.getMessages();

      // Stream the agent
      const eventStream = agent.streamEvents(
        { messages },
        {
          version: "v2",
          recursionLimit: config.agent.maxIterations * 2,
        },
      );

      const collectedSources: AgentResponse["sources"] = [];
      const wrappedHandler: StreamEventHandler = async (event) => {
        if (event.type === "sources") {
          collectedSources.push(...event.documents);
        }
        await onEvent(event);
      };

      const output = await processAgentStream(eventStream, wrappedHandler);

      // Add AI response to memory
      if (output) {
        memory.addAIMessage(output);
      }

      return { output, sources: collectedSources, messages: [] };
    },
  };
}

// ============================================
// Helpers
// ============================================

/**
 * Extracts text from various LLM content formats.
 * - String: returned as-is
 * - Array of content blocks (Anthropic format): text blocks joined
 */
function extractTextFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((block: any) => block.type === "text" && block.text)
      .map((block: any) => block.text)
      .join("");
  }
  return "";
}

/**
 * Extracts source documents from tool messages in the conversation.
 */
function extractSourcesFromMessages(
  messages: BaseMessage[],
): AgentResponse["sources"] {
  const sources: AgentResponse["sources"] = [];

  for (const msg of messages) {
    if (msg._getType() !== "tool") continue;

    const content = typeof msg.content === "string" ? msg.content : "";
    if (!content.includes("Found") || !content.includes("relevant document")) {
      continue;
    }

    // Parse the knowledge_search output format
    const resultBlocks = content.split("--- Result ");
    for (const block of resultBlocks) {
      if (!block.trim()) continue;

      const sourceMatch = block.match(
        /Source:\s*(.+?)(?:\s*\(page\s*(\d+)\))?(?:\s*\[chunk\s*(\d+)\])?$/m,
      );
      const contentMatch = block.match(/Content:\s*([\s\S]*?)(?=\n---|$)/);

      if (contentMatch) {
        sources.push({
          content: contentMatch[1].trim(),
          source: sourceMatch?.[1]?.trim() ?? "Unknown",
          page: sourceMatch?.[2] ? parseInt(sourceMatch[2], 10) : undefined,
          chunkIndex: sourceMatch?.[3]
            ? parseInt(sourceMatch[3], 10)
            : undefined,
        });
      }
    }
  }

  return sources;
}

// ============================================
// Convenience function
// ============================================

/**
 * Quick one-shot agent invocation. Creates the agent, runs a single query,
 * and returns the response. Useful for CLI and scripts.
 *
 * @example
 * ```ts
 * const response = await runAgent(config, "What is in my documents?");
 * console.log(response.output);
 * ```
 */
export async function runAgent(
  config: AgentConfig,
  input: string,
  options: Partial<CreateAgentOptions> = {},
): Promise<AgentResponse> {
  const agent = await createAgent({ config, ...options });
  return agent.invoke(input);
}
