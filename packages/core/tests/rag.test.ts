import { describe, it, expect, vi, beforeEach } from "vitest";
import { Document } from "@langchain/core/documents";
import { writeFileSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

import { loadDocuments, loadDocumentsFromUrl, isSupportedExtension, SUPPORTED_EXTENSIONS } from "../src/rag/loaders.js";
import { splitDocuments, createSplitter } from "../src/rag/splitter.js";
import { createEmbeddings, SUPPORTED_EMBEDDING_PROVIDERS } from "../src/rag/embeddings.js";
import type { AgentConfig } from "../src/config.js";

// ============================================
// Test config helper
// ============================================

function makeConfig(overrides: Partial<AgentConfig["rag"]> = {}): AgentConfig {
  return {
    llm: {
      provider: "openai",
      apiKey: "sk-test",
      model: "gpt-4o",
      temperature: 0.7,
    },
    embedding: {
      provider: "openai",
      model: "text-embedding-3-small",
      apiKey: "sk-test",
    },
    chroma: {
      url: "http://localhost:8000",
      collection: "test",
    },
    rag: {
      chunkSize: 100,
      chunkOverlap: 20,
      topK: 5,
      searchType: "similarity",
      ...overrides,
    },
    agent: { maxIterations: 10 },
    api: { port: 3001, host: "localhost" },
  };
}

// ============================================
// Temporary test files
// ============================================

const TEST_DIR = join(tmpdir(), "ai-agent-test-" + Date.now());

function setupTestFiles() {
  mkdirSync(TEST_DIR, { recursive: true });

  writeFileSync(
    join(TEST_DIR, "sample.txt"),
    "This is a sample text file.\nIt has multiple lines.\nUseful for testing document loading.",
  );

  writeFileSync(
    join(TEST_DIR, "sample.md"),
    "# Heading\n\nThis is a **markdown** document.\n\n## Section 2\n\nWith multiple sections.",
  );

  writeFileSync(
    join(TEST_DIR, "sample.csv"),
    "name,age,city\nAlice,30,New York\nBob,25,London\nCharlie,35,Tokyo",
  );
}

function cleanupTestFiles() {
  try {
    rmSync(TEST_DIR, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

// ============================================
// Document Loaders
// ============================================

describe("loaders", () => {
  beforeEach(() => {
    setupTestFiles();
    return () => cleanupTestFiles();
  });

  describe("loadDocuments", () => {
    it("should load a .txt file", async () => {
      const docs = await loadDocuments(join(TEST_DIR, "sample.txt"));

      expect(docs).toHaveLength(1);
      expect(docs[0].pageContent).toContain("sample text file");
      expect(docs[0].metadata.source).toContain("sample.txt");
      expect(docs[0].metadata.fileType).toBe(".txt");
    });

    it("should load a .md file as text", async () => {
      const docs = await loadDocuments(join(TEST_DIR, "sample.md"));

      expect(docs).toHaveLength(1);
      expect(docs[0].pageContent).toContain("# Heading");
      expect(docs[0].pageContent).toContain("**markdown**");
      expect(docs[0].metadata.fileType).toBe(".md");
    });

    it("should load a .csv file", async () => {
      const docs = await loadDocuments(join(TEST_DIR, "sample.csv"));

      // CSV loader creates one document per row
      expect(docs.length).toBeGreaterThanOrEqual(3);
      const allContent = docs.map((d) => d.pageContent).join(" ");
      expect(allContent).toContain("Alice");
      expect(allContent).toContain("Bob");
    });

    it("should throw on unsupported file type", async () => {
      const unsupportedFile = join(TEST_DIR, "test.xyz");
      writeFileSync(unsupportedFile, "content");

      await expect(loadDocuments(unsupportedFile)).rejects.toThrow(
        "Unsupported file type",
      );
    });
  });

  describe("isSupportedExtension", () => {
    it("should return true for supported extensions", () => {
      expect(isSupportedExtension(".txt")).toBe(true);
      expect(isSupportedExtension(".md")).toBe(true);
      expect(isSupportedExtension(".csv")).toBe(true);
      expect(isSupportedExtension(".pdf")).toBe(true);
    });

    it("should return false for unsupported extensions", () => {
      expect(isSupportedExtension(".xyz")).toBe(false);
      expect(isSupportedExtension(".docx")).toBe(false);
      expect(isSupportedExtension(".png")).toBe(false);
    });
  });

  describe("SUPPORTED_EXTENSIONS", () => {
    it("should include the main formats", () => {
      expect(SUPPORTED_EXTENSIONS).toContain(".txt");
      expect(SUPPORTED_EXTENSIONS).toContain(".md");
      expect(SUPPORTED_EXTENSIONS).toContain(".csv");
      expect(SUPPORTED_EXTENSIONS).toContain(".pdf");
    });
  });
});

// ============================================
// Text Splitter
// ============================================

describe("splitter", () => {
  const config = makeConfig({ chunkSize: 50, chunkOverlap: 10 });

  describe("splitDocuments", () => {
    it("should split a long document into chunks", async () => {
      const longText = Array(20).fill("This is a sentence. ").join("");
      const docs = [
        new Document({
          pageContent: longText,
          metadata: { source: "test.txt" },
        }),
      ];

      const chunks = await splitDocuments(docs, config);

      expect(chunks.length).toBeGreaterThan(1);
      // Each chunk should be at most chunkSize
      for (const chunk of chunks) {
        expect(chunk.pageContent.length).toBeLessThanOrEqual(55); // some tolerance
      }
    });

    it("should preserve source metadata in chunks", async () => {
      const docs = [
        new Document({
          pageContent: "A ".repeat(100),
          metadata: { source: "origin.txt", author: "test" },
        }),
      ];

      const chunks = await splitDocuments(docs, config);

      for (const chunk of chunks) {
        expect(chunk.metadata.source).toBe("origin.txt");
        expect(chunk.metadata.author).toBe("test");
      }
    });

    it("should add chunkIndex and totalChunks metadata", async () => {
      const docs = [
        new Document({
          pageContent: "Word ".repeat(200),
          metadata: { source: "test.txt" },
        }),
      ];

      const chunks = await splitDocuments(docs, config);

      expect(chunks[0].metadata.chunkIndex).toBe(0);
      expect(chunks[0].metadata.totalChunks).toBe(chunks.length);
      expect(chunks[chunks.length - 1].metadata.chunkIndex).toBe(
        chunks.length - 1,
      );
    });

    it("should not split short documents", async () => {
      const docs = [
        new Document({
          pageContent: "Short.",
          metadata: { source: "short.txt" },
        }),
      ];

      const chunks = await splitDocuments(docs, config);

      expect(chunks).toHaveLength(1);
      expect(chunks[0].pageContent).toBe("Short.");
      expect(chunks[0].metadata.chunkIndex).toBe(0);
      expect(chunks[0].metadata.totalChunks).toBe(1);
    });
  });

  describe("createSplitter", () => {
    it("should return a RecursiveCharacterTextSplitter", () => {
      const splitter = createSplitter(config);
      expect(splitter).toBeDefined();
      expect(splitter.constructor.name).toBe("RecursiveCharacterTextSplitter");
    });
  });
});

// ============================================
// Embeddings
// ============================================

describe("embeddings", () => {
  describe("createEmbeddings", () => {
    it("should create OpenAI embeddings", async () => {
      const config = makeConfig();
      const embeddings = await createEmbeddings(config);

      expect(embeddings).toBeDefined();
      expect(embeddings.constructor.name).toBe("OpenAIEmbeddings");
    });
  });

  describe("SUPPORTED_EMBEDDING_PROVIDERS", () => {
    it("should have openai and ollama", () => {
      expect(Object.keys(SUPPORTED_EMBEDDING_PROVIDERS)).toEqual([
        "openai",
        "ollama",
      ]);
    });

    it("should have labels and default models", () => {
      for (const provider of Object.values(SUPPORTED_EMBEDDING_PROVIDERS)) {
        expect(provider.label).toBeTruthy();
        expect(provider.defaultModel).toBeTruthy();
        expect(provider.models).toContain(provider.defaultModel);
      }
    });
  });
});
