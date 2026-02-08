import { useState, useCallback, useEffect } from "react";
import {
  uploadDocument,
  ingestUrl,
  listDocuments,
  deleteDocument,
  listCollections,
  createCollection,
  deleteCollection as apiDeleteCollection,
  type UploadedDoc,
  type Collection,
  type IngestResult,
} from "../lib/api";

export function useDocuments() {
  const [documents, setDocuments] = useState<UploadedDoc[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [docs, cols] = await Promise.all([listDocuments(), listCollections()]);
      setDocuments(docs.documents);
      setCollections(cols.collections);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const upload = useCallback(async (file: File): Promise<IngestResult | null> => {
    setIsUploading(true);
    setError(null);
    try {
      const res = await uploadDocument(file);
      await refresh();
      return res.result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      return null;
    } finally {
      setIsUploading(false);
    }
  }, [refresh]);

  const ingestFromUrl = useCallback(async (url: string): Promise<IngestResult | null> => {
    setIsUploading(true);
    setError(null);
    try {
      const res = await ingestUrl(url);
      await refresh();
      return res.result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ingestion failed");
      return null;
    } finally {
      setIsUploading(false);
    }
  }, [refresh]);

  const removeDocument = useCallback(async (filename: string) => {
    try {
      await deleteDocument(filename);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }, [refresh]);

  const addCollection = useCallback(async (name: string) => {
    try {
      await createCollection(name);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create collection");
    }
  }, [refresh]);

  const removeCollection = useCallback(async (name: string) => {
    try {
      await apiDeleteCollection(name);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete collection");
    }
  }, [refresh]);

  return {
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
  };
}
