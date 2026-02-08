import { Document } from "@langchain/core/documents";
import { CSVLoader } from "@langchain/community/document_loaders/fs/csv";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { readFile } from "fs/promises";
import { extname } from "path";

// ============================================
// Document Loaders
// ============================================

/** Supported file extensions and their types */
export const SUPPORTED_EXTENSIONS = [
  ".txt",
  ".md",
  ".csv",
  ".pdf",
] as const;

export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

/**
 * Loads documents from a file path, automatically selecting the right
 * loader based on file extension.
 *
 * Supported formats:
 * - `.txt` — Plain text
 * - `.md` — Markdown (loaded as text)
 * - `.csv` — CSV (each row becomes a document)
 * - `.pdf` — PDF (each page becomes a document)
 *
 * Each document includes metadata with the source file path.
 *
 * @param filePath - Path to the file to load
 * @returns Array of LangChain `Document` objects
 *
 * @example
 * ```ts
 * const docs = await loadDocuments("./data/report.pdf");
 * console.log(docs.length); // number of pages
 * console.log(docs[0].metadata.source); // "./data/report.pdf"
 * ```
 */
export async function loadDocuments(filePath: string): Promise<Document[]> {
  const ext = extname(filePath).toLowerCase() as SupportedExtension;

  const docs = await loadWithLoader(filePath, ext);

  // Ensure all documents have source metadata
  return docs.map((doc) => ({
    ...doc,
    metadata: {
      ...doc.metadata,
      source: filePath,
      fileType: ext,
    },
  }));
}

/**
 * Loads documents from a web URL using a simple fetch-based approach.
 *
 * @param url - The URL to fetch and convert to a document
 * @returns Array with a single Document containing the page text
 *
 * @example
 * ```ts
 * const docs = await loadDocumentsFromUrl("https://example.com/article");
 * ```
 */
export async function loadDocumentsFromUrl(url: string): Promise<Document[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const text = await response.text();

    // Strip HTML tags for a basic text extraction
    const cleanText = contentType.includes("text/html")
      ? stripHtml(text)
      : text;

    return [
      new Document({
        pageContent: cleanText,
        metadata: {
          source: url,
          fileType: "url",
          contentType,
        },
      }),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to load URL "${url}": ${message}`);
  }
}

/**
 * Checks if a file extension is supported for loading.
 */
export function isSupportedExtension(ext: string): ext is SupportedExtension {
  return SUPPORTED_EXTENSIONS.includes(ext.toLowerCase() as SupportedExtension);
}

// ============================================
// Internal helpers
// ============================================

async function loadWithLoader(filePath: string, ext: string): Promise<Document[]> {
  switch (ext) {
    case ".txt":
    case ".md": {
      // Simple text/markdown loader — no external dependency needed
      const content = await readFile(filePath, "utf-8");
      return [
        new Document({
          pageContent: content,
          metadata: { source: filePath },
        }),
      ];
    }

    case ".csv": {
      const loader = new CSVLoader(filePath);
      return loader.load();
    }

    case ".pdf": {
      const loader = new PDFLoader(filePath, { splitPages: true });
      return loader.load();
    }

    default:
      throw new Error(
        `Unsupported file type: "${ext}". ` +
        `Supported: ${SUPPORTED_EXTENSIONS.join(", ")}`,
      );
  }
}

/**
 * Basic HTML tag stripping. For production, consider using
 * CheerioWebBaseLoader from @langchain/community instead.
 */
function stripHtml(html: string): string {
  return html
    // Remove script and style blocks
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    // Remove HTML tags
    .replace(/<[^>]+>/g, " ")
    // Decode common HTML entities
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();
}
