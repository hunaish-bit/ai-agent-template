import { Chroma } from "@langchain/community/vectorstores/chroma";
import type { Embeddings } from "@langchain/core/embeddings";
import type { VectorStoreRetrieverInterface } from "@langchain/core/vectorstores";
import type { Document } from "@langchain/core/documents";
import type { AgentConfig } from "../config.js";

// ============================================
// Vector Store (ChromaDB)
// ============================================

/**
 * Creates a ChromaDB vector store client connected to the configured
 * collection and embedding model.
 *
 * @param config - Agent configuration (uses `chroma.url`, `chroma.collection`)
 * @param embeddings - A LangChain embeddings model
 * @returns A LangChain `Chroma` vector store instance
 *
 * @example
 * ```ts
 * const embeddings = await createEmbeddings(config);
 * const vectorStore = await createVectorStore(config, embeddings);
 * ```
 */
export async function createVectorStore(
  config: AgentConfig,
  embeddings: Embeddings,
): Promise<Chroma> {
  const vectorStore = new Chroma(embeddings, {
    url: config.chroma.url,
    collectionName: config.chroma.collection,
  });

  return vectorStore;
}

/**
 * Creates a retriever from the vector store with the configured
 * search type and parameters.
 *
 * @param vectorStore - A Chroma vector store instance
 * @param config - Agent configuration (uses `rag.topK`, `rag.searchType`)
 * @returns A LangChain retriever ready for use with the agent
 *
 * @example
 * ```ts
 * const retriever = getRetriever(vectorStore, config);
 * const docs = await retriever.invoke("What is TypeScript?");
 * ```
 */
export function getRetriever(
  vectorStore: Chroma,
  config: AgentConfig,
): VectorStoreRetrieverInterface {
  const { topK, searchType } = config.rag;

  return vectorStore.asRetriever({
    k: topK,
    searchType: searchType === "mmr" ? "mmr" : "similarity",
    ...(searchType === "mmr" && {
      searchKwargs: {
        fetchK: topK * 3, // Fetch more candidates for MMR diversity
        lambda: 0.7, // Balance relevance (1.0) vs diversity (0.0)
      },
    }),
  });
}

/**
 * Adds documents to the vector store.
 * Automatically sanitizes metadata to ensure ChromaDB compatibility
 * (only string, number, boolean, or null values are allowed).
 *
 * @param vectorStore - A Chroma vector store instance
 * @param documents - Array of documents to add
 * @returns Array of IDs assigned to the stored documents
 */
export async function addDocuments(
  vectorStore: Chroma,
  documents: Document[],
): Promise<string[]> {
  const sanitized = documents.map((doc) => ({
    ...doc,
    metadata: sanitizeMetadata(doc.metadata),
  }));
  const ids = await vectorStore.addDocuments(sanitized);
  return ids;
}

/**
 * Sanitizes metadata for ChromaDB compatibility.
 * ChromaDB only accepts string, number, boolean, or null values.
 * Objects/arrays are JSON-stringified, undefined is dropped.
 */
function sanitizeMetadata(
  metadata: Record<string, unknown>,
): Record<string, string | number | boolean | null> {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (value === undefined) continue;
    if (value === null) {
      clean[key] = null;
    } else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      clean[key] = value;
    } else {
      // Convert objects/arrays to JSON string
      clean[key] = JSON.stringify(value);
    }
  }
  return clean;
}

/**
 * Performs a direct similarity search on the vector store.
 * Useful for testing or when you need more control than the retriever provides.
 *
 * @param vectorStore - A Chroma vector store instance
 * @param query - The search query
 * @param topK - Number of results to return
 * @returns Array of documents with their similarity scores
 */
export async function similaritySearch(
  vectorStore: Chroma,
  query: string,
  topK: number = 5,
): Promise<Array<[Document, number]>> {
  return vectorStore.similaritySearchWithScore(query, topK);
}

/**
 * Deletes a collection from ChromaDB.
 * WARNING: This permanently removes all documents in the collection.
 */
export async function deleteCollection(
  config: AgentConfig,
  embeddings: Embeddings,
): Promise<void> {
  const vectorStore = new Chroma(embeddings, {
    url: config.chroma.url,
    collectionName: config.chroma.collection,
  });

  await vectorStore.delete({ filter: {} });
}
