#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { createInterface } from "readline";
import {
  loadConfig,
  createAgent,
  createEmbeddings,
  createVectorStore,
  getRetriever,
  ingestDocuments,
  similaritySearch,
  listToolMetadata,
  getLLMLabel,
  SUPPORTED_EXTENSIONS,
  SUPPORTED_PROVIDERS,
  SUPPORTED_EMBEDDING_PROVIDERS,
  type IngestProgressEvent,
  type AgentStreamEvent,
} from "@ai-agent/core";

// ============================================
// CLI Setup
// ============================================

const program = new Command();

program
  .name("agent")
  .description("RAG AI Agent CLI — ingest documents, search, and chat")
  .version("0.1.0");

// ============================================
// Command: ingest
// ============================================

program
  .command("ingest <source>")
  .description("Ingest a document into the knowledge base")
  .option("-c, --collection <name>", "Target collection name")
  .option("--chunk-size <size>", "Override chunk size")
  .option("--chunk-overlap <overlap>", "Override chunk overlap")
  .action(async (source: string, opts) => {
    try {
      const config = loadConfig();

      if (opts.collection) config.chroma.collection = opts.collection;
      if (opts.chunkSize) config.rag.chunkSize = parseInt(opts.chunkSize, 10);
      if (opts.chunkOverlap) config.rag.chunkOverlap = parseInt(opts.chunkOverlap, 10);

      console.log(chalk.blue("📄 Ingesting:"), source);
      console.log(chalk.gray(`   Collection: ${config.chroma.collection}`));
      console.log(chalk.gray(`   Chunk size: ${config.rag.chunkSize} / overlap: ${config.rag.chunkOverlap}`));
      console.log();

      const embeddings = await createEmbeddings(config);
      const vectorStore = await createVectorStore(config, embeddings);

      const onProgress = (event: IngestProgressEvent) => {
        switch (event.step) {
          case "loading":
            console.log(chalk.yellow("⏳ Loading document..."));
            break;
          case "loaded":
            console.log(chalk.green(`✓ Loaded ${event.documentCount} document(s)`));
            break;
          case "splitting":
            console.log(chalk.yellow("⏳ Splitting into chunks..."));
            break;
          case "split":
            console.log(chalk.green(`✓ Created ${event.chunkCount} chunks`));
            break;
          case "embedding":
            console.log(chalk.yellow(`⏳ Embedding ${event.chunkCount} chunks...`));
            break;
          case "stored":
            console.log(chalk.green(`✓ Stored ${event.chunkCount} chunks in ChromaDB`));
            break;
          case "error":
            console.log(chalk.red(`✗ Error: ${event.error}`));
            break;
        }
      };

      const result = await ingestDocuments(source, vectorStore, config, { onProgress });

      console.log();
      console.log(chalk.green.bold("✅ Ingestion complete!"));
      console.log(chalk.gray(`   Source: ${result.source}`));
      console.log(chalk.gray(`   Documents: ${result.documentCount}`));
      console.log(chalk.gray(`   Chunks: ${result.chunkCount}`));
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// ============================================
// Command: search
// ============================================

program
  .command("search <query>")
  .description("Search the knowledge base")
  .option("-k, --top-k <number>", "Number of results", "5")
  .option("-c, --collection <name>", "Collection to search")
  .action(async (query: string, opts) => {
    try {
      const config = loadConfig();

      if (opts.collection) config.chroma.collection = opts.collection;
      const topK = parseInt(opts.topK, 10);

      console.log(chalk.blue("🔍 Searching:"), query);
      console.log(chalk.gray(`   Collection: ${config.chroma.collection} | Top-K: ${topK}`));
      console.log();

      const embeddings = await createEmbeddings(config);
      const vectorStore = await createVectorStore(config, embeddings);
      const results = await similaritySearch(vectorStore, query, topK);

      if (results.length === 0) {
        console.log(chalk.yellow("No results found."));
        return;
      }

      console.log(chalk.green(`Found ${results.length} result(s):\n`));

      for (const [doc, score] of results) {
        const source = doc.metadata?.source ?? "Unknown";
        const page = doc.metadata?.page != null ? ` (page ${doc.metadata.page})` : "";
        const chunk = doc.metadata?.chunkIndex != null ? ` [chunk ${doc.metadata.chunkIndex}]` : "";

        console.log(chalk.cyan(`─── ${source}${page}${chunk} `) + chalk.gray(`(score: ${score.toFixed(4)})`));
        console.log(doc.pageContent.slice(0, 300));
        if (doc.pageContent.length > 300) console.log(chalk.gray("..."));
        console.log();
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// ============================================
// Command: chat (interactive REPL)
// ============================================

program
  .command("chat")
  .description("Start an interactive chat with the RAG agent")
  .option("--no-rag", "Disable RAG (no knowledge base)")
  .option("-c, --collection <name>", "Collection to use")
  .option("-p, --preset <name>", "Prompt preset: default, minimal, strict", "default")
  .action(async (opts) => {
    try {
      const config = loadConfig();

      if (opts.collection) config.chroma.collection = opts.collection;

      console.log(chalk.blue.bold("\n🤖 RAG AI Agent — Interactive Chat"));
      console.log(chalk.gray(`   Model: ${getLLMLabel(config)}`));
      console.log(chalk.gray(`   RAG: ${opts.rag !== false ? `enabled (${config.chroma.collection})` : "disabled"}`));
      console.log(chalk.gray(`   Type "exit" or "quit" to leave, "clear" to reset history\n`));

      const agent = await createAgent({
        config,
        enableRAG: opts.rag !== false,
      });

      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      const prompt = () => {
        rl.question(chalk.green("\nYou: "), async (input) => {
          const trimmed = input.trim();

          if (!trimmed) {
            prompt();
            return;
          }

          if (trimmed === "exit" || trimmed === "quit") {
            console.log(chalk.gray("\nGoodbye! 👋\n"));
            rl.close();
            process.exit(0);
          }

          if (trimmed === "clear") {
            agent.memory.clear();
            console.log(chalk.yellow("🗑️  Conversation cleared."));
            prompt();
            return;
          }

          try {
            process.stdout.write(chalk.cyan("\nAgent: "));

            await agent.stream(trimmed, (event: AgentStreamEvent) => {
              switch (event.type) {
                case "token":
                  process.stdout.write(event.content);
                  break;
                case "tool_start":
                  process.stdout.write(
                    chalk.gray(`\n   [Using ${event.name}...]\n`),
                  );
                  break;
                case "tool_end":
                  process.stdout.write(
                    chalk.gray(`   [${event.name} done]\n`),
                  );
                  break;
                case "sources":
                  console.log();
                  console.log(chalk.gray("   📚 Sources:"));
                  for (const doc of event.documents) {
                    const page = doc.page != null ? ` p.${doc.page}` : "";
                    console.log(chalk.gray(`      - ${doc.source}${page}`));
                  }
                  break;
                case "error":
                  console.log(chalk.red(`\n   Error: ${event.message}`));
                  break;
              }
            });

            console.log(); // newline after streaming
          } catch (error) {
            console.error(
              chalk.red("\nError:"),
              error instanceof Error ? error.message : error,
            );
          }

          prompt();
        });
      };

      prompt();
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// ============================================
// Command: run (single query)
// ============================================

program
  .command("run <query>")
  .description("Run a single query against the RAG agent")
  .option("--no-rag", "Disable RAG")
  .option("-c, --collection <name>", "Collection to use")
  .action(async (query: string, opts) => {
    try {
      const config = loadConfig();

      if (opts.collection) config.chroma.collection = opts.collection;

      console.log(chalk.blue("🤖 Running query:"), query);
      console.log(chalk.gray(`   Model: ${getLLMLabel(config)}\n`));

      const agent = await createAgent({
        config,
        enableRAG: opts.rag !== false,
      });

      const response = await agent.invoke(query);

      console.log(chalk.cyan("Agent:"), response.output);

      if (response.sources.length > 0) {
        console.log(chalk.gray("\n📚 Sources:"));
        for (const source of response.sources) {
          const page = source.page != null ? ` (page ${source.page})` : "";
          console.log(chalk.gray(`   - ${source.source}${page}`));
        }
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

// ============================================
// Command: list-tools
// ============================================

program
  .command("list-tools")
  .description("List available agent tools")
  .action(() => {
    const tools = listToolMetadata();

    console.log(chalk.blue.bold("\n🔧 Available Tools\n"));

    for (const tool of tools) {
      const status = tool.available
        ? chalk.green("✓ available")
        : chalk.yellow("○ needs config");
      console.log(`  ${chalk.white.bold(tool.name)} ${status}`);
      console.log(`  ${chalk.gray(tool.description)}\n`);
    }
  });

// ============================================
// Command: info
// ============================================

program
  .command("info")
  .description("Show current configuration and status")
  .action(() => {
    try {
      const config = loadConfig();

      console.log(chalk.blue.bold("\n📋 Agent Configuration\n"));

      console.log(chalk.white.bold("  LLM"));
      console.log(chalk.gray(`    Provider:    ${config.llm.provider}`));
      console.log(chalk.gray(`    Model:       ${config.llm.model}`));
      console.log(chalk.gray(`    Temperature: ${config.llm.temperature}`));

      console.log(chalk.white.bold("\n  Embeddings"));
      console.log(chalk.gray(`    Provider: ${config.embedding.provider}`));
      console.log(chalk.gray(`    Model:    ${config.embedding.model}`));

      console.log(chalk.white.bold("\n  Vector Store (ChromaDB)"));
      console.log(chalk.gray(`    URL:        ${config.chroma.url}`));
      console.log(chalk.gray(`    Collection: ${config.chroma.collection}`));

      console.log(chalk.white.bold("\n  RAG Pipeline"));
      console.log(chalk.gray(`    Chunk size:    ${config.rag.chunkSize}`));
      console.log(chalk.gray(`    Chunk overlap: ${config.rag.chunkOverlap}`));
      console.log(chalk.gray(`    Top-K:         ${config.rag.topK}`));
      console.log(chalk.gray(`    Search type:   ${config.rag.searchType}`));

      console.log(chalk.white.bold("\n  Agent"));
      console.log(chalk.gray(`    Max iterations: ${config.agent.maxIterations}`));

      console.log(chalk.white.bold("\n  Supported LLM Providers"));
      for (const [key, provider] of Object.entries(SUPPORTED_PROVIDERS)) {
        console.log(chalk.gray(`    ${key}: ${provider.models.join(", ")}`));
      }

      console.log(chalk.white.bold("\n  Supported Embedding Providers"));
      for (const [key, provider] of Object.entries(SUPPORTED_EMBEDDING_PROVIDERS)) {
        console.log(chalk.gray(`    ${key}: ${provider.models.join(", ")}`));
      }

      console.log(chalk.white.bold("\n  Supported File Types"));
      console.log(chalk.gray(`    ${SUPPORTED_EXTENSIONS.join(", ")}`));

      console.log();
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : error);
      console.log(chalk.yellow("\nTip: Copy .env.example to .env and fill in your API keys."));
      process.exit(1);
    }
  });

// ============================================
// Parse and run
// ============================================

program.parse();
