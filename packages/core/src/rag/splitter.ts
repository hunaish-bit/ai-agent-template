import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { Document } from "@langchain/core/documents";
import type { AgentConfig } from "../config.js";

// ============================================
// Document Splitter
// ============================================

/**
 * Splits documents into smaller chunks for embedding and retrieval.
 *
 * Uses LangChain's `RecursiveCharacterTextSplitter` which tries to split
 * at natural boundaries (paragraphs, sentences, words) before falling back
 * to character-level splitting.
 *
 * Each output chunk inherits the original document's metadata and gets
 * additional `chunkIndex` and `totalChunks` fields.
 *
 * @param documents - Array of documents to split
 * @param config - Agent configuration (uses `rag.chunkSize` and `rag.chunkOverlap`)
 * @returns Array of smaller document chunks
 *
 * @example
 * ```ts
 * const docs = await loadDocuments("./report.pdf");
 * const chunks = await splitDocuments(docs, config);
 * console.log(chunks.length); // many more than docs.length
 * console.log(chunks[0].metadata.chunkIndex); // 0
 * ```
 */
export async function splitDocuments(
  documents: Document[],
  config: AgentConfig,
): Promise<Document[]> {
  const { chunkSize, chunkOverlap } = config.rag;

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap,
    // Split hierarchy: paragraphs → sentences → words → characters
    separators: ["\n\n", "\n", ". ", " ", ""],
  });

  const chunks = await splitter.splitDocuments(documents);

  // Group chunks by source to add per-source indexing
  const sourceGroups = new Map<string, Document[]>();
  for (const chunk of chunks) {
    const source = chunk.metadata?.source ?? "unknown";
    if (!sourceGroups.has(source)) {
      sourceGroups.set(source, []);
    }
    sourceGroups.get(source)!.push(chunk);
  }

  // Add chunk indexing metadata
  const indexedChunks: Document[] = [];
  for (const [_source, sourceChunks] of sourceGroups) {
    for (let i = 0; i < sourceChunks.length; i++) {
      const chunk = sourceChunks[i];
      indexedChunks.push({
        ...chunk,
        metadata: {
          ...chunk.metadata,
          chunkIndex: i,
          totalChunks: sourceChunks.length,
        },
      });
    }
  }

  return indexedChunks;
}

/**
 * Creates a configured text splitter instance.
 * Useful if you need more control over the splitting process.
 */
export function createSplitter(
  config: AgentConfig,
): RecursiveCharacterTextSplitter {
  return new RecursiveCharacterTextSplitter({
    chunkSize: config.rag.chunkSize,
    chunkOverlap: config.rag.chunkOverlap,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });
}
