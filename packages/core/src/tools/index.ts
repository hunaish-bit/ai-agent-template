import type { StructuredToolInterface } from "@langchain/core/tools";
import type { BaseRetrieverInterface } from "@langchain/core/retrievers";
import { createKnowledgeSearchTool } from "./knowledge-search.js";
import { calculatorTool } from "./calculator.js";
import { webSearchTool } from "./web-search.js";

// ============================================
// Tool Registry
// ============================================

export interface GetToolsOptions {
  /**
   * A LangChain retriever for the knowledge search tool.
   * If not provided, the knowledge-search tool is excluded.
   */
  retriever?: BaseRetrieverInterface;

  /**
   * Explicitly enable/disable individual tools.
   * All are enabled by default (if their dependencies are available).
   */
  enable?: {
    knowledgeSearch?: boolean;
    calculator?: boolean;
    webSearch?: boolean;
  };
}

/**
 * Returns the array of tools available to the agent.
 *
 * The knowledge-search tool requires a retriever — if one is not passed,
 * it will be omitted from the list (useful for non-RAG scenarios).
 *
 * @example
 * ```ts
 * // RAG-enabled agent (all tools)
 * const tools = getTools({ retriever: myRetriever });
 *
 * // Minimal agent (no RAG)
 * const tools = getTools();
 * ```
 */
export function getTools(options: GetToolsOptions = {}): StructuredToolInterface[] {
  const { retriever, enable = {} } = options;
  const tools: StructuredToolInterface[] = [];

  // Primary tool: knowledge base search
  if (retriever && enable.knowledgeSearch !== false) {
    tools.push(createKnowledgeSearchTool(retriever));
  }

  // Supplementary tools
  if (enable.calculator !== false) {
    tools.push(calculatorTool);
  }

  if (enable.webSearch !== false) {
    tools.push(webSearchTool);
  }

  return tools;
}

/**
 * Lists metadata about all registered tools (for CLI / UI display).
 */
export function listToolMetadata(
  options: GetToolsOptions = {},
): Array<{ name: string; description: string; available: boolean }> {
  const { retriever, enable = {} } = options;

  return [
    {
      name: "knowledge_search",
      description: "Search the knowledge base for relevant documents",
      available: !!retriever && enable.knowledgeSearch !== false,
    },
    {
      name: "calculator",
      description: "Evaluate mathematical expressions",
      available: enable.calculator !== false,
    },
    {
      name: "web_search",
      description: "Search the web for current information",
      available: enable.webSearch !== false,
    },
  ];
}
