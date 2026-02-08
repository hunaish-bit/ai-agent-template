import type { Chroma } from "@langchain/community/vectorstores/chroma";
import type { Document } from "@langchain/core/documents";
import type { AgentConfig } from "../config.js";
import { loadDocuments, loadDocumentsFromUrl } from "./loaders.js";
import { splitDocuments } from "./splitter.js";
import { addDocuments } from "./vectorstore.js";

// ============================================
// Ingestion Pipeline
// ============================================

/** Progress callback for tracking ingestion steps */
export type IngestProgressCallback = (event: IngestProgressEvent) => void;

export type IngestProgressEvent =
  | { step: "loading"; source: string }
  | { step: "loaded"; source: string; documentCount: number }
  | { step: "splitting"; documentCount: number }
  | { step: "split"; chunkCount: number }
  | { step: "embedding"; chunkCount: number }
  | { step: "stored"; chunkCount: number; ids: string[] }
  | { step: "error"; source: string; error: string };

export interface IngestOptions {
  /** Called at each step of the pipeline for progress tracking */
  onProgress?: IngestProgressCallback;
  /** Additional metadata to attach to all ingested documents */
  metadata?: Record<string, unknown>;
}

export interface IngestResult {
  /** The original source (file path or URL) */
  source: string;
  /** Number of raw documents loaded */
  documentCount: number;
  /** Number of chunks after splitting */
  chunkCount: number;
  /** IDs assigned by the vector store */
  ids: string[];
}

/**
 * Full ingestion pipeline: Load → Split → Embed → Store.
 *
 * Takes a file path or URL, processes it through the RAG pipeline,
 * and stores the resulting vectors in ChromaDB.
 *
 * @param source - File path (PDF, TXT, CSV, MD) or URL
 * @param vectorStore - A Chroma vector store instance
 * @param config - Agent configuration
 * @param options - Optional progress callback and extra metadata
 * @returns Ingestion result with counts and IDs
 *
 * @example
 * ```ts
 * const result = await ingestDocuments("./docs/manual.pdf", vectorStore, config, {
 *   onProgress: (e) => console.log(e.step),
 *   metadata: { category: "manual" },
 * });
 * console.log(`Ingested ${result.chunkCount} chunks`);
 * ```
 */
export async function ingestDocuments(
  source: string,
  vectorStore: Chroma,
  config: AgentConfig,
  options: IngestOptions = {},
): Promise<IngestResult> {
  const { onProgress, metadata } = options;

  // 1. LOAD
  onProgress?.({ step: "loading", source });

  let rawDocs: Document[];
  try {
    if (isUrl(source)) {
      rawDocs = await loadDocumentsFromUrl(source);
    } else {
      rawDocs = await loadDocuments(source);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    onProgress?.({ step: "error", source, error: message });
    throw new Error(`Failed to load "${source}": ${message}`);
  }

  onProgress?.({ step: "loaded", source, documentCount: rawDocs.length });

  // 2. SPLIT
  onProgress?.({ step: "splitting", documentCount: rawDocs.length });
  const chunks = await splitDocuments(rawDocs, config);
  onProgress?.({ step: "split", chunkCount: chunks.length });

  // 3. ATTACH EXTRA METADATA
  const enrichedChunks = chunks.map((chunk) => ({
    ...chunk,
    metadata: {
      ...chunk.metadata,
      ...metadata,
      ingestedAt: new Date().toISOString(),
    },
  }));

  // 4. EMBED & STORE
  onProgress?.({ step: "embedding", chunkCount: enrichedChunks.length });
  const ids = await addDocuments(vectorStore, enrichedChunks);
  onProgress?.({ step: "stored", chunkCount: enrichedChunks.length, ids });

  return {
    source,
    documentCount: rawDocs.length,
    chunkCount: enrichedChunks.length,
    ids,
  };
}

/**
 * Ingests multiple sources in sequence.
 * Returns results for all sources, including any that failed.
 */
export async function ingestMultiple(
  sources: string[],
  vectorStore: Chroma,
  config: AgentConfig,
  options: IngestOptions = {},
): Promise<{
  results: IngestResult[];
  errors: Array<{ source: string; error: string }>;
}> {
  const results: IngestResult[] = [];
  const errors: Array<{ source: string; error: string }> = [];

  for (const source of sources) {
    try {
      const result = await ingestDocuments(source, vectorStore, config, options);
      results.push(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push({ source, error: message });
    }
  }

  return { results, errors };
}

// ============================================
// Helpers
// ============================================

function isUrl(source: string): boolean {
  try {
    const url = new URL(source);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
