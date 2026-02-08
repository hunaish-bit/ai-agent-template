import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";

// ============================================
// Web Search Tool (Stub)
// ============================================

/**
 * A web search tool stub.
 *
 * This is a placeholder that returns a message indicating web search
 * is not configured. Replace this with a real implementation using:
 * - Tavily API (recommended, built into LangChain)
 * - SerpAPI
 * - Brave Search API
 * - Google Custom Search
 *
 * @example Replacing with Tavily:
 * ```ts
 * import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
 *
 * export const webSearchTool = new TavilySearchResults({
 *   apiKey: process.env.TAVILY_API_KEY,
 *   maxResults: 5,
 * });
 * ```
 */
export const webSearchTool = new DynamicStructuredTool({
  name: "web_search",
  description:
    "Search the web for current information. Use this when the user asks about " +
    "recent events, real-time data, or topics not covered in the knowledge base. " +
    "NOTE: This is a stub — configure a search API (Tavily, SerpAPI, etc.) for real results.",
  schema: z.object({
    query: z
      .string()
      .describe("The search query to look up on the web"),
    maxResults: z
      .number()
      .int()
      .min(1)
      .max(10)
      .default(5)
      .describe("Maximum number of results to return"),
  }),
  func: async ({ query, maxResults }): Promise<string> => {
    // -------------------------------------------------------
    // STUB: Replace this with a real web search integration
    // -------------------------------------------------------
    return [
      `Web search is not configured.`,
      ``,
      `To enable web search, choose one of these options:`,
      ``,
      `1. Tavily (recommended):`,
      `   - Get an API key at https://tavily.com`,
      `   - Set TAVILY_API_KEY in your .env`,
      `   - Replace this stub with TavilySearchResults`,
      ``,
      `2. SerpAPI:`,
      `   - Get an API key at https://serpapi.com`,
      `   - Set SERPAPI_API_KEY in your .env`,
      ``,
      `Query attempted: "${query}" (max ${maxResults} results)`,
    ].join("\n");
  },
});
