// RAG Pipeline — Public Exports
// ============================================

// Embeddings
export { createEmbeddings, SUPPORTED_EMBEDDING_PROVIDERS } from "./embeddings.js";

// Document Loading
export {
  loadDocuments,
  loadDocumentsFromUrl,
  isSupportedExtension,
  SUPPORTED_EXTENSIONS,
} from "./loaders.js";

// Text Splitting
export { splitDocuments, createSplitter } from "./splitter.js";

// Vector Store
export {
  createVectorStore,
  getRetriever,
  addDocuments,
  similaritySearch,
  deleteCollection,
} from "./vectorstore.js";

// Ingestion Pipeline
export {
  ingestDocuments,
  ingestMultiple,
  type IngestResult,
  type IngestOptions,
  type IngestProgressEvent,
  type IngestProgressCallback,
} from "./ingest.js";
