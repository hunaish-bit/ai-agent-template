import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { loadConfig, createAgent, createEmbeddings, createVectorStore } from "@ai-agent/core";

import { setAppState } from "./state.js";
import { chatRoutes } from "./routes/chat.js";
import { documentRoutes } from "./routes/documents.js";
import { collectionsRoutes } from "./routes/collections.js";

// ============================================
// App setup
// ============================================

const app = new Hono();

// Middleware
app.use("*", logger());
app.use(
  "*",
  cors({
    origin: ["http://localhost:5173", "http://localhost:3000"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  }),
);

// ============================================
// Routes
// ============================================

// Health check
app.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Mount route modules
app.route("/api", chatRoutes);
app.route("/api", documentRoutes);
app.route("/api", collectionsRoutes);

// ============================================
// Start server
// ============================================

async function main() {
  try {
    console.log("🚀 Starting RAG AI Agent API server...\n");

    // Load config
    const config = loadConfig();
    console.log(`   LLM:        ${config.llm.provider} / ${config.llm.model}`);
    console.log(`   Embeddings: ${config.embedding.provider} / ${config.embedding.model}`);
    console.log(`   ChromaDB:   ${config.chroma.url} (${config.chroma.collection})`);

    // Initialize embeddings and vector store
    console.log("\n   Initializing embeddings...");
    const embeddings = await createEmbeddings(config);

    console.log("   Connecting to ChromaDB...");
    const vectorStore = await createVectorStore(config, embeddings);

    // Create the agent
    console.log("   Creating RAG agent...");
    const agent = await createAgent({ config });

    // Store shared state
    setAppState({ agent, config, vectorStore });

    // Start HTTP server
    const port = config.api.port;
    const host = config.api.host;

    serve(
      { fetch: app.fetch, port, hostname: host },
      (info) => {
        console.log(`\n✅ API server running at http://${host}:${info.port}`);
        console.log(`   Health:      GET  /api/health`);
        console.log(`   Chat:        POST /api/chat`);
        console.log(`   Documents:   POST /api/documents`);
        console.log(`   Search:      GET  /api/documents/search?q=...`);
        console.log(`   Collections: GET  /api/collections\n`);
      },
    );
  } catch (error) {
    console.error(
      "❌ Failed to start server:",
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  }
}

main();
