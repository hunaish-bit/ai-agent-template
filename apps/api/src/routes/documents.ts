import { Hono } from "hono";
import { getAppState } from "../state.js";
import {
  ingestDocuments,
  similaritySearch,
  isSupportedExtension,
  SUPPORTED_EXTENSIONS,
  type IngestProgressEvent,
} from "@ai-agent/core";
import { writeFile, mkdir, unlink, readdir, stat } from "fs/promises";
import { join, extname } from "path";

// ============================================
// Document Routes
// ============================================

export const documentRoutes = new Hono();

const UPLOAD_DIR = join(process.cwd(), "uploads");

/**
 * POST /api/documents
 *
 * Upload and ingest a document into the knowledge base.
 *
 * Accepts multipart/form-data with a "file" field.
 * Optionally accepts "collection" and "metadata" fields.
 *
 * Response (JSON):
 * {
 *   "success": true,
 *   "result": { "source": "...", "documentCount": 1, "chunkCount": 15, "ids": [...] }
 * }
 */
documentRoutes.post("/documents", async (c) => {
  const { config, vectorStore } = getAppState();

  try {
    const formData = await c.req.formData();
    const file = formData.get("file") as File | null;
    const metadataStr = formData.get("metadata") as string | null;

    if (!file) {
      return c.json({ error: "No file provided. Use 'file' field in multipart form data." }, 400);
    }

    // Validate file type
    const ext = extname(file.name).toLowerCase();
    if (!isSupportedExtension(ext)) {
      return c.json(
        {
          error: `Unsupported file type: ${ext}. Supported: ${SUPPORTED_EXTENSIONS.join(", ")}`,
        },
        400,
      );
    }

    // Save file to uploads directory
    await mkdir(UPLOAD_DIR, { recursive: true });
    const filePath = join(UPLOAD_DIR, `${Date.now()}-${file.name}`);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(filePath, buffer);

    // Parse optional metadata
    let metadata: Record<string, unknown> = {};
    if (metadataStr) {
      try {
        metadata = JSON.parse(metadataStr);
      } catch {
        // ignore invalid metadata
      }
    }
    metadata.originalName = file.name;

    // Ingest
    const progressEvents: IngestProgressEvent[] = [];
    const result = await ingestDocuments(filePath, vectorStore, config, {
      metadata,
      onProgress: (event) => progressEvents.push(event),
    });

    return c.json({
      success: true,
      result: {
        source: file.name,
        documentCount: result.documentCount,
        chunkCount: result.chunkCount,
        ids: result.ids,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * POST /api/documents/ingest-url
 *
 * Ingest a document from a URL.
 *
 * Request body:
 * { "url": "https://example.com/article", "metadata": {} }
 */
documentRoutes.post("/documents/ingest-url", async (c) => {
  const { config, vectorStore } = getAppState();

  try {
    const body = await c.req.json<{ url: string; metadata?: Record<string, unknown> }>();

    if (!body.url?.trim()) {
      return c.json({ error: "URL is required" }, 400);
    }

    const result = await ingestDocuments(body.url, vectorStore, config, {
      metadata: body.metadata,
    });

    return c.json({
      success: true,
      result: {
        source: body.url,
        documentCount: result.documentCount,
        chunkCount: result.chunkCount,
        ids: result.ids,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /api/documents/search?q=query&topK=5
 *
 * Search the knowledge base and return matching documents with scores.
 */
documentRoutes.get("/documents/search", async (c) => {
  const { config, vectorStore } = getAppState();

  const query = c.req.query("q");
  const topK = parseInt(c.req.query("topK") ?? String(config.rag.topK), 10);

  if (!query?.trim()) {
    return c.json({ error: "Query parameter 'q' is required" }, 400);
  }

  try {
    const results = await similaritySearch(vectorStore, query, topK);

    const documents = results.map(([doc, score]) => ({
      content: doc.pageContent,
      score,
      metadata: doc.metadata,
    }));

    return c.json({ query, documents, count: documents.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /api/documents
 *
 * List uploaded documents (files in the uploads directory).
 */
documentRoutes.get("/documents", async (c) => {
  try {
    await mkdir(UPLOAD_DIR, { recursive: true });
    const files = await readdir(UPLOAD_DIR);

    const documents = await Promise.all(
      files.map(async (name) => {
        const filePath = join(UPLOAD_DIR, name);
        const stats = await stat(filePath);
        return {
          name,
          size: stats.size,
          uploadedAt: stats.mtime.toISOString(),
        };
      }),
    );

    return c.json({ documents, count: documents.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * DELETE /api/documents/:filename
 *
 * Delete an uploaded document file.
 * Note: This removes the file but does NOT remove vectors from ChromaDB.
 */
documentRoutes.delete("/documents/:filename", async (c) => {
  const filename = c.req.param("filename");
  const filePath = join(UPLOAD_DIR, filename);

  try {
    await unlink(filePath);
    return c.json({ success: true, message: `Deleted ${filename}` });
  } catch (error) {
    return c.json({ error: `File not found: ${filename}` }, 404);
  }
});
