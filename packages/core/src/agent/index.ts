// Agent — Public Exports
// ============================================

export {
  createAgent,
  runAgent,
  type CreateAgentOptions,
  type RAGAgent,
  type AgentResponse,
} from "./agent.js";

export {
  ConversationMemory,
  type MemoryOptions,
  type SerializedMemory,
} from "./memory.js";

export {
  createAgentPrompt,
  createRAGChainPrompt,
  createPromptFromPreset,
  DEFAULT_RAG_SYSTEM_PROMPT,
  MINIMAL_SYSTEM_PROMPT,
  STRICT_RAG_SYSTEM_PROMPT,
  PROMPT_PRESETS,
  type PromptPreset,
  type PromptOptions,
} from "./prompts.js";

export {
  processAgentStream,
  type AgentStreamEvent,
  type StreamEventHandler,
  type SourceDocument,
} from "./callbacks.js";
