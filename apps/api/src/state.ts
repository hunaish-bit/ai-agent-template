import type { RAGAgent } from "@ai-agent/core";
import type { loadConfig, createVectorStore } from "@ai-agent/core";

// ============================================
// Shared Application State
// ============================================

export interface AppState {
  agent: RAGAgent;
  config: ReturnType<typeof loadConfig>;
  vectorStore: Awaited<ReturnType<typeof createVectorStore>>;
}

let appState: AppState | null = null;

export function setAppState(state: AppState): void {
  appState = state;
}

export function getAppState(): AppState {
  if (!appState) {
    throw new Error("Server not initialized. Wait for startup to complete.");
  }
  return appState;
}
