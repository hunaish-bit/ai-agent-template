// ============================================
// API Client
// ============================================

const API_BASE = "/api";

/** Generic JSON fetch helper */
async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

// --- Chat ---

export interface ChatMessage {
  type: "human" | "ai" | "tool" | "system";
  content: string;
}

export interface ChatResponse {
  output: string;
  sources: SourceDoc[];
}

export interface SourceDoc {
  content: string;
  source: string;
  page?: number;
  chunkIndex?: number;
  score?: number;
}

export interface SSEEvent {
  event: string;
  data: string;
}

export function streamChat(
  message: string,
  onEvent: (event: string, data: any) => void,
  onDone: () => void,
  onError: (err: Error) => void,
): AbortController {
  const controller = new AbortController();

  fetch(`${API_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, stream: true }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        let currentEvent = "message";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              onEvent(currentEvent, data);
            } catch {
              // skip malformed data
            }
          }
        }
      }

      onDone();
    })
    .catch((err) => {
      if (err.name !== "AbortError") onError(err);
    });

  return controller;
}

export async function sendChat(message: string): Promise<ChatResponse> {
  return fetchJSON("/chat", {
    method: "POST",
    body: JSON.stringify({ message, stream: false }),
  });
}

export async function getChatHistory(): Promise<{ messages: ChatMessage[]; count: number }> {
  return fetchJSON("/chat/history");
}

export async function clearChatHistory(): Promise<void> {
  await fetchJSON("/chat/history", { method: "DELETE" });
}

// --- Documents ---

export interface UploadedDoc {
  name: string;
  size: number;
  uploadedAt: string;
}

export interface IngestResult {
  source: string;
  documentCount: number;
  chunkCount: number;
  ids: string[];
}

export async function uploadDocument(file: File, metadata?: Record<string, unknown>): Promise<{ success: boolean; result: IngestResult }> {
  const formData = new FormData();
  formData.append("file", file);
  if (metadata) formData.append("metadata", JSON.stringify(metadata));

  const res = await fetch(`${API_BASE}/documents`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export async function ingestUrl(url: string): Promise<{ success: boolean; result: IngestResult }> {
  return fetchJSON("/documents/ingest-url", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function listDocuments(): Promise<{ documents: UploadedDoc[]; count: number }> {
  return fetchJSON("/documents");
}

export async function deleteDocument(filename: string): Promise<void> {
  await fetchJSON(`/documents/${encodeURIComponent(filename)}`, { method: "DELETE" });
}

export async function searchDocuments(query: string, topK?: number): Promise<{ documents: any[]; count: number }> {
  const params = new URLSearchParams({ q: query });
  if (topK) params.set("topK", String(topK));
  return fetchJSON(`/documents/search?${params}`);
}

// --- Collections ---

export interface Collection {
  name: string;
}

export async function listCollections(): Promise<{ collections: Collection[]; count: number }> {
  return fetchJSON("/collections");
}

export async function createCollection(name: string): Promise<void> {
  await fetchJSON("/collections", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function deleteCollection(name: string): Promise<void> {
  await fetchJSON(`/collections/${encodeURIComponent(name)}`, { method: "DELETE" });
}

export async function getCollectionInfo(name: string): Promise<{ name: string; count: number }> {
  return fetchJSON(`/collections/${encodeURIComponent(name)}/info`);
}

// --- Health ---

export async function checkHealth(): Promise<{ status: string }> {
  return fetchJSON("/health");
}
