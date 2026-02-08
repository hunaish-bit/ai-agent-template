// @ai-agent/core — RAG AI Agent Core Library
// ============================================

// Config
export { loadConfig, type AgentConfig } from "./config.js";

// LLM
export { createLLM, getLLMLabel, SUPPORTED_PROVIDERS } from "./llm/factory.js";

// RAG Pipeline
export {
  createEmbeddings,
  SUPPORTED_EMBEDDING_PROVIDERS,
  loadDocuments,
  loadDocumentsFromUrl,
  isSupportedExtension,
  SUPPORTED_EXTENSIONS,
  splitDocuments,
  createSplitter,
  createVectorStore,
  getRetriever,
  addDocuments,
  similaritySearch,
  deleteCollection,
  ingestDocuments,
  ingestMultiple,
  type IngestResult,
  type IngestOptions,
  type IngestProgressEvent,
  type IngestProgressCallback,
} from "./rag/index.js";

// Agent, Memory, Prompts, Callbacks
export {
  createAgent,
  runAgent,
  type CreateAgentOptions,
  type RAGAgent,
  type AgentResponse,
  ConversationMemory,
  type MemoryOptions,
  type SerializedMemory,
  createAgentPrompt,
  createRAGChainPrompt,
  createPromptFromPreset,
  DEFAULT_RAG_SYSTEM_PROMPT,
  MINIMAL_SYSTEM_PROMPT,
  STRICT_RAG_SYSTEM_PROMPT,
  PROMPT_PRESETS,
  type PromptPreset,
  type PromptOptions,
  processAgentStream,
  type AgentStreamEvent,
  type StreamEventHandler,
  type SourceDocument,
} from "./agent/index.js";

// Tools
export { getTools, listToolMetadata } from "./tools/index.js";
export { createKnowledgeSearchTool } from "./tools/knowledge-search.js";
export { calculatorTool } from "./tools/calculator.js";
export { webSearchTool } from "./tools/web-search.js";

// Re-export ChromaClient for convenience
export { ChromaClient } from "chromadb";
