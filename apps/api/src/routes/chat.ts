import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { getAppState } from "../state.js";
import type { AgentStreamEvent } from "@ai-agent/core";

// ============================================
// Chat Routes
// ============================================

export const chatRoutes = new Hono();

/**
 * POST /api/chat
 *
 * Send a message to the RAG agent and receive a streaming response via SSE.
 *
 * Request body:
 * {
 *   "message": "What is TypeScript?",
 *   "stream": true  // optional, defaults to true
 * }
 *
 * Response (SSE stream):
 *   event: token       data: { "content": "Type" }
 *   event: tool_start  data: { "name": "knowledge_search", "input": {...} }
 *   event: tool_end    data: { "name": "knowledge_search", "output": "..." }
 *   event: sources     data: { "documents": [...] }
 *   event: agent_end   data: { "output": "full response text" }
 *
 * Response (non-streaming JSON):
 * {
 *   "output": "TypeScript is...",
 *   "sources": [{ "content": "...", "source": "guide.pdf", "page": 3 }]
 * }
 */
chatRoutes.post("/chat", async (c) => {
  const { agent } = getAppState();

  const body = await c.req.json<{
    message: string;
    stream?: boolean;
  }>();

  if (!body.message?.trim()) {
    return c.json({ error: "Message is required" }, 400);
  }

  const shouldStream = body.stream !== false;

  // ---- Non-streaming mode ----
  if (!shouldStream) {
    try {
      const response = await agent.invoke(body.message);
      return c.json({
        output: response.output,
        sources: response.sources,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return c.json({ error: message }, 500);
    }
  }

  // ---- Streaming mode (SSE) ----
  return streamSSE(c, async (stream) => {
    try {
      await agent.stream(body.message, async (event: AgentStreamEvent) => {
        // Map each event type to an SSE event
        switch (event.type) {
          case "agent_start":
            await stream.writeSSE({
              event: "agent_start",
              data: JSON.stringify({ timestamp: Date.now() }),
            });
            break;

          case "token":
            await stream.writeSSE({
              event: "token",
              data: JSON.stringify({ content: event.content }),
            });
            break;

          case "tool_start":
            await stream.writeSSE({
              event: "tool_start",
              data: JSON.stringify({
                name: event.name,
                input: event.input,
              }),
            });
            break;

          case "tool_end":
            await stream.writeSSE({
              event: "tool_end",
              data: JSON.stringify({
                name: event.name,
                output: event.output,
              }),
            });
            break;

          case "sources":
            await stream.writeSSE({
              event: "sources",
              data: JSON.stringify({ documents: event.documents }),
            });
            break;

          case "agent_end":
            await stream.writeSSE({
              event: "agent_end",
              data: JSON.stringify({ output: event.output }),
            });
            break;

          case "error":
            await stream.writeSSE({
              event: "error",
              data: JSON.stringify({ message: event.message }),
            });
            break;
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message }),
      });
    }
  });
});

/**
 * GET /api/chat/history
 *
 * Returns the current conversation history.
 */
chatRoutes.get("/chat/history", (c) => {
  const { agent } = getAppState();

  const messages = agent.memory.getConversationMessages().map((msg) => ({
    type: msg._getType(),
    content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
  }));

  return c.json({ messages, count: messages.length });
});

/**
 * DELETE /api/chat/history
 *
 * Clears the conversation history.
 */
chatRoutes.delete("/chat/history", (c) => {
  const { agent } = getAppState();
  agent.memory.clear();
  return c.json({ success: true, message: "Conversation history cleared" });
});
