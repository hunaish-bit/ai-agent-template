import { useState, useCallback, type DragEvent } from "react";
import { Header } from "../components/layout/Header";
import { useDocuments } from "../hooks/useDocuments";
import {
  Upload,
  Link,
  FileText,
  Trash2,
  Database,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";

export function KnowledgeBasePage() {
  const {
    documents,
    collections,
    isUploading,
    error,
    upload,
    ingestFromUrl,
    removeDocument,
    addCollection,
    removeCollection,
    refresh,
  } = useDocuments();

  const [isDragging, setIsDragging] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [collectionInput, setCollectionInput] = useState("");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // --- File upload handlers ---

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        const result = await upload(file);
        if (result) {
          setSuccessMsg(`Ingested "${file.name}": ${result.chunkCount} chunks`);
          setTimeout(() => setSuccessMsg(null), 4000);
        }
      }
    },
    [upload],
  );

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
  );

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleUrlIngest = async () => {
    if (!urlInput.trim()) return;
    const result = await ingestFromUrl(urlInput.trim());
    if (result) {
      setUrlInput("");
      setSuccessMsg(`Ingested URL: ${result.chunkCount} chunks`);
      setTimeout(() => setSuccessMsg(null), 4000);
    }
  };

  const handleCreateCollection = async () => {
    if (!collectionInput.trim()) return;
    await addCollection(collectionInput.trim());
    setCollectionInput("");
  };

  return (
    <div className="flex h-full flex-col">
      <Header title="Knowledge Base" />

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-8">
          {/* Status messages */}
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400">
              <CheckCircle2 size={16} />
              {successMsg}
            </div>
          )}

          {/* Upload section */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Upload Documents
            </h3>

            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={() => setIsDragging(false)}
              className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 transition-colors ${
                isDragging
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                  : "border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-gray-600"
              }`}
            >
              {isUploading ? (
                <Loader2 size={32} className="mb-2 animate-spin text-blue-500" />
              ) : (
                <Upload size={32} className="mb-2 text-gray-400" />
              )}
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {isUploading ? "Processing..." : "Drag & drop files here"}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                PDF, TXT, CSV, Markdown
              </p>
              <label className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
                Choose Files
                <input
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md,.csv"
                  className="hidden"
                  onChange={(e) => e.target.files && handleFiles(e.target.files)}
                  disabled={isUploading}
                />
              </label>
            </div>

            {/* URL ingestion */}
            <div className="mt-4 flex items-center gap-2">
              <Link size={16} className="shrink-0 text-gray-400" />
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Or paste a URL to ingest..."
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                onKeyDown={(e) => e.key === "Enter" && handleUrlIngest()}
              />
              <button
                onClick={handleUrlIngest}
                disabled={!urlInput.trim() || isUploading}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-40"
              >
                Ingest
              </button>
            </div>
          </section>

          {/* Documents list */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                Uploaded Documents ({documents.length})
              </h3>
              <button
                onClick={refresh}
                className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
              >
                <RefreshCw size={12} />
                Refresh
              </button>
            </div>

            {documents.length === 0 ? (
              <p className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
                No documents uploaded yet. Upload files above to get started.
              </p>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.name}
                    className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <FileText size={18} className="shrink-0 text-blue-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                        {doc.name}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatSize(doc.size)} &middot; {new Date(doc.uploadedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={() => removeDocument(doc.name)}
                      className="rounded p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Collections */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Collections ({collections.length})
            </h3>

            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={collectionInput}
                onChange={(e) => setCollectionInput(e.target.value)}
                placeholder="New collection name..."
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                onKeyDown={(e) => e.key === "Enter" && handleCreateCollection()}
              />
              <button
                onClick={handleCreateCollection}
                disabled={!collectionInput.trim()}
                className="flex items-center gap-1 rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200 disabled:opacity-40 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                <Plus size={14} />
                Create
              </button>
            </div>

            {collections.length === 0 ? (
              <p className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-6 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
                No collections found. Start ChromaDB and create one above.
              </p>
            ) : (
              <div className="space-y-2">
                {collections.map((col) => (
                  <div
                    key={col.name}
                    className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <Database size={18} className="shrink-0 text-purple-500" />
                    <span className="flex-1 text-sm font-medium text-gray-900 dark:text-white">
                      {col.name}
                    </span>
                    <button
                      onClick={() => removeCollection(col.name)}
                      className="rounded p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
