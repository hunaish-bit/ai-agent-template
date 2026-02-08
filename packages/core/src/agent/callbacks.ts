// ============================================
// Streaming Event Types
// ============================================

/**
 * Events emitted during agent execution.
 * Used by the API server to send SSE events to the frontend.
 */
export type AgentStreamEvent =
  | { type: "token"; content: string }
  | { type: "tool_start"; name: string; input: Record<string, unknown> }
  | { type: "tool_end"; name: string; output: string }
  | { type: "agent_start" }
  | { type: "agent_end"; output: string }
  | { type: "error"; message: string }
  | { type: "sources"; documents: SourceDocument[] };

export interface SourceDocument {
  content: string;
  source: string;
  page?: number;
  chunkIndex?: number;
  score?: number;
}

/**
 * Callback function for receiving stream events.
 * Can be sync or async — async handlers will be awaited.
 */
export type StreamEventHandler = (event: AgentStreamEvent) => void | Promise<void>;

/**
 * Processes the stream from a ReactAgent into structured events.
 *
 * The agent's `.streamEvents()` method emits various LangChain events.
 * This function filters and transforms them into our simpler `AgentStreamEvent` types
 * that are easy to serialize as SSE and consume in the React frontend.
 *
 * @param stream - The async iterable from `agent.streamEvents()`
 * @param onEvent - Callback invoked for each structured event
 *
 * @example
 * ```ts
 * const stream = agent.streamEvents(input, { version: "v2" });
 * await processAgentStream(stream, (event) => {
 *   if (event.type === "token") process.stdout.write(event.content);
 *   if (event.type === "tool_start") console.log(`Using tool: ${event.name}`);
 * });
 * ```
 */
export async function processAgentStream(
  stream: AsyncIterable<any>,
  onEvent: StreamEventHandler,
): Promise<string> {
  let finalOutput = "";

  await onEvent({ type: "agent_start" });

  try {
    for await (const event of stream) {
      const kind = event.event;

      // LLM token streaming
      if (kind === "on_chat_model_stream") {
        const chunk = event.data?.chunk;
        const text = extractTextContent(chunk?.content);
        if (text) {
          finalOutput += text;
          await onEvent({ type: "token", content: text });
        }
      }

      // Tool invocation start
      if (kind === "on_tool_start") {
        const toolName = event.name ?? "unknown_tool";
        const toolInput = event.data?.input ?? {};
        await onEvent({ type: "tool_start", name: toolName, input: toolInput });
      }

      // Tool invocation end
      if (kind === "on_tool_end") {
        const toolName = event.name ?? "unknown_tool";
        const toolOutput =
          typeof event.data?.output === "string"
            ? event.data.output
            : JSON.stringify(event.data?.output ?? "");

        await onEvent({ type: "tool_end", name: toolName, output: toolOutput });

        // Extract sources from knowledge_search results
        if (toolName === "knowledge_search") {
          const sources = extractSources(toolOutput);
          if (sources.length > 0) {
            await onEvent({ type: "sources", documents: sources });
          }
        }
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await onEvent({ type: "error", message });
  }

  await onEvent({ type: "agent_end", output: finalOutput });
  return finalOutput;
}

// ============================================
// Source extraction
// ============================================

/**
 * Extracts text content from various LLM response formats.
 * - String: returned as-is
 * - Array of content blocks (Anthropic): text blocks joined
 */
function extractTextContent(content: unknown): string {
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
 * Parses the knowledge_search tool output to extract source documents.
 * The tool output format is defined in tools/knowledge-search.ts
 */
function extractSources(toolOutput: string): SourceDocument[] {
  const sources: SourceDocument[] = [];
  const resultBlocks = toolOutput.split("--- Result ");

  for (const block of resultBlocks) {
    if (!block.trim()) continue;

    const sourceMatch = block.match(/Source:\s*(.+?)(?:\s*\(page\s*(\d+)\))?(?:\s*\[chunk\s*(\d+)\])?$/m);
    const contentMatch = block.match(/Content:\s*([\s\S]*?)(?=\n---|$)/);

    if (contentMatch) {
      sources.push({
        content: contentMatch[1].trim(),
        source: sourceMatch?.[1]?.trim() ?? "Unknown",
        page: sourceMatch?.[2] ? parseInt(sourceMatch[2], 10) : undefined,
        chunkIndex: sourceMatch?.[3] ? parseInt(sourceMatch[3], 10) : undefined,
      });
    }
  }

  return sources;
}
