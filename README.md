# RAG AI Agent Template

A production-ready **Retrieval-Augmented Generation (RAG) AI Agent** built with TypeScript, LangChain.js, ChromaDB, and React.

## Features

- **RAG Pipeline** — Ingest documents (PDF, TXT, CSV, Markdown, web URLs), chunk, embed, and store in a vector database
- **Intelligent Agent** — ReAct agent loop that retrieves relevant context before answering, with source citations
- **Multi-Provider LLM** — Swap between OpenAI, Anthropic, and Google via a single env var
- **Chat UI** — Modern React interface with streaming responses, source cards, and dark mode
- **Knowledge Base Management** — Upload, list, and delete documents through the UI or CLI
- **CLI** — Full control from the terminal: ingest, search, chat, manage collections

## Architecture

```
┌──────────────────────────────────┐
│         React Frontend           │
│  Chat UI + Knowledge Base Mgmt   │
└──────────────┬───────────────────┘
               │ /api
┌──────────────┴───────────────────┐
│          Hono API Server         │
│  /chat  /documents  /collections │
└──────────────┬───────────────────┘
               │
┌──────────────┴───────────────────┐
│        @ai-agent/core            │
│  ┌─────────┐  ┌───────────────┐  │
│  │  Agent   │  │ RAG Pipeline  │  │
│  │  (ReAct) │  │ Ingest/Retrieve│ │
│  └────┬─────┘  └───────┬───────┘  │
│       │                │          │
│  ┌────┴────┐    ┌──────┴───────┐ │
│  │  Tools  │    │   ChromaDB   │ │
│  └─────────┘    └──────────────┘ │
└──────────────────────────────────┘
```

## Project Structure

```
ai-agent-template/
├── packages/core/     # RAG engine, agent logic, tools
├── apps/cli/          # Command-line interface
├── apps/api/          # Hono API server
└── apps/web/          # React frontend (Vite + Tailwind)
```

## Getting Started

### Prerequisites

- Node.js >= 20
- pnpm >= 9
- Docker (for ChromaDB)

### Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Copy env and add your API keys
cp .env.example .env

# 3. Start ChromaDB
docker compose up -d

# 4. Run the dev servers (API + Web)
pnpm dev
```

### CLI Usage

```bash
# Ingest a document
pnpm cli ingest ./docs/my-file.pdf

# Search the knowledge base
pnpm cli search "How does authentication work?"

# Interactive chat
pnpm cli chat

# List ingested documents
pnpm cli list-docs
```

## Configuration

All configuration is via environment variables. See [.env.example](.env.example) for the full list.

| Variable | Description | Default |
|----------|-------------|---------|
| `LLM_PROVIDER` | LLM provider (openai, anthropic, google) | `openai` |
| `LLM_MODEL` | Model name | `gpt-4o` |
| `EMBEDDING_PROVIDER` | Embedding provider (openai, ollama) | `openai` |
| `CHROMA_URL` | ChromaDB server URL | `http://localhost:8000` |
| `RAG_CHUNK_SIZE` | Document chunk size in characters | `1000` |
| `RAG_TOP_K` | Number of chunks to retrieve | `5` |

## Adding Custom Tools

Create a new file in `packages/core/src/tools/`:

```typescript
import { DynamicStructuredTool } from "langchain/tools";
import { z } from "zod";

export const myTool = new DynamicStructuredTool({
  name: "my_tool",
  description: "Describe what this tool does",
  schema: z.object({
    input: z.string().describe("The input parameter"),
  }),
  func: async ({ input }) => {
    // Your tool logic here
    return `Result for: ${input}`;
  },
});
```

Then register it in `packages/core/src/tools/index.ts`.

## License

MIT
