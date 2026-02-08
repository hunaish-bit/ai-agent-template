import { Hono } from "hono";
import { ChromaClient } from "@ai-agent/core";
import { getAppState } from "../state.js";

// ============================================
// Collection Routes
// ============================================

export const collectionsRoutes = new Hono();

/**
 * Helper to get a ChromaDB client from config.
 */
function getChromaClient() {
  const { config } = getAppState();
  return new ChromaClient({ path: config.chroma.url });
}

/**
 * GET /api/collections
 *
 * List all collections in ChromaDB.
 */
collectionsRoutes.get("/collections", async (c) => {
  try {
    const client = getChromaClient();
    const collections = await client.listCollections();

    return c.json({
      collections: collections.map((col: any) => ({
        name: typeof col === "string" ? col : col.name,
      })),
      count: collections.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * POST /api/collections
 *
 * Create a new collection.
 *
 * Request body:
 * { "name": "my-collection" }
 */
collectionsRoutes.post("/collections", async (c) => {
  try {
    const body = await c.req.json<{ name: string }>();

    if (!body.name?.trim()) {
      return c.json({ error: "Collection name is required" }, 400);
    }

    const client = getChromaClient();
    await client.getOrCreateCollection({ name: body.name });

    return c.json({
      success: true,
      message: `Collection "${body.name}" created`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * DELETE /api/collections/:name
 *
 * Delete a collection and all its documents.
 * WARNING: This permanently removes all data in the collection.
 */
collectionsRoutes.delete("/collections/:name", async (c) => {
  const name = c.req.param("name");

  try {
    const client = getChromaClient();
    await client.deleteCollection({ name });

    return c.json({
      success: true,
      message: `Collection "${name}" deleted`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});

/**
 * GET /api/collections/:name/info
 *
 * Get info about a specific collection (count, etc.).
 */
collectionsRoutes.get("/collections/:name/info", async (c) => {
  const name = c.req.param("name");

  try {
    const client = getChromaClient();
    const collection = await client.getCollection({ name });
    const count = await collection.count();

    return c.json({
      name,
      count,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return c.json({ error: message }, 500);
  }
});
