import { useState, useCallback, useRef } from "react";
import { streamChat, clearChatHistory, type SourceDoc } from "../lib/api";

export interface Message {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  sources?: SourceDoc[];
  toolCalls?: ToolCall[];
  isStreaming?: boolean;
}

export interface ToolCall {
  name: string;
  input: Record<string, unknown>;
  output?: string;
  status: "running" | "done";
}

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback((input: string) => {
    if (!input.trim() || isLoading) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
    };

    const assistantId = crypto.randomUUID();
    const assistantMsg: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
      toolCalls: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsLoading(true);

    const controller = streamChat(
      input,
      (event, data) => {
        setMessages((prev) => {
          const msgs = [...prev];
          const idx = msgs.findIndex((m) => m.id === assistantId);
          if (idx === -1) return prev;
          const msg = { ...msgs[idx] };

          switch (event) {
            case "token":
              msg.content += data.content;
              break;
            case "tool_start":
              msg.toolCalls = [
                ...(msg.toolCalls ?? []),
                { name: data.name, input: data.input, status: "running" },
              ];
              break;
            case "tool_end":
              msg.toolCalls = (msg.toolCalls ?? []).map((tc) =>
                tc.name === data.name && tc.status === "running"
                  ? { ...tc, output: data.output, status: "done" as const }
                  : tc,
              );
              break;
            case "sources":
              msg.sources = [...(msg.sources ?? []), ...data.documents];
              break;
            case "error":
              msg.content += `\n\n**Error:** ${data.message}`;
              break;
          }

          msgs[idx] = msg;
          return msgs;
        });
      },
      () => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m)),
        );
        setIsLoading(false);
      },
      (err) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: m.content || `Error: ${err.message}`, isStreaming: false }
              : m,
          ),
        );
        setIsLoading(false);
      },
    );

    abortRef.current = controller;
  }, [isLoading]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsLoading(false);
    setMessages((prev) => prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)));
  }, []);

  const clearMessages = useCallback(async () => {
    setMessages([]);
    try { await clearChatHistory(); } catch { /* ignore */ }
  }, []);

  return { messages, isLoading, sendMessage, stopStreaming, clearMessages };
}
