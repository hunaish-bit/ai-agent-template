import { describe, it, expect, vi } from "vitest";
import { Document } from "@langchain/core/documents";
import { getTools, listToolMetadata } from "../src/tools/index.js";
import { calculatorTool } from "../src/tools/calculator.js";
import { webSearchTool } from "../src/tools/web-search.js";
import { createKnowledgeSearchTool } from "../src/tools/knowledge-search.js";

// ============================================
// Mock retriever
// ============================================

function createMockRetriever(docs: Document[] = []) {
  return {
    invoke: vi.fn().mockResolvedValue(docs),
    // Satisfy the BaseRetrieverInterface shape
    getRelevantDocuments: vi.fn().mockResolvedValue(docs),
    lc_namespace: ["test"],
  };
}

// ============================================
// Tool Registry
// ============================================

describe("getTools", () => {
  it("should return calculator and web_search by default (no retriever)", () => {
    const tools = getTools();

    expect(tools).toHaveLength(2);
    expect(tools.map((t) => t.name)).toEqual(["calculator", "web_search"]);
  });

  it("should include knowledge_search when retriever is provided", () => {
    const retriever = createMockRetriever();
    const tools = getTools({ retriever: retriever as any });

    expect(tools).toHaveLength(3);
    expect(tools.map((t) => t.name)).toEqual([
      "knowledge_search",
      "calculator",
      "web_search",
    ]);
  });

  it("should allow disabling individual tools", () => {
    const tools = getTools({
      enable: { calculator: false, webSearch: false },
    });

    expect(tools).toHaveLength(0);
  });

  it("should allow disabling knowledge_search even with retriever", () => {
    const retriever = createMockRetriever();
    const tools = getTools({
      retriever: retriever as any,
      enable: { knowledgeSearch: false },
    });

    expect(tools).toHaveLength(2);
    expect(tools.map((t) => t.name)).not.toContain("knowledge_search");
  });
});

describe("listToolMetadata", () => {
  it("should list all tools with availability", () => {
    const meta = listToolMetadata();

    expect(meta).toHaveLength(3);
    expect(meta[0]).toEqual({
      name: "knowledge_search",
      description: expect.any(String),
      available: false, // no retriever
    });
    expect(meta[1]).toEqual({
      name: "calculator",
      description: expect.any(String),
      available: true,
    });
  });

  it("should mark knowledge_search as available with retriever", () => {
    const retriever = createMockRetriever();
    const meta = listToolMetadata({ retriever: retriever as any });

    expect(meta[0].available).toBe(true);
  });
});

// ============================================
// Calculator Tool
// ============================================

describe("calculatorTool", () => {
  it("should have correct name and description", () => {
    expect(calculatorTool.name).toBe("calculator");
    expect(calculatorTool.description).toContain("mathematical");
  });

  it("should evaluate basic arithmetic", async () => {
    const result = await calculatorTool.invoke({ expression: "2 + 3" });
    expect(result).toBe("2 + 3 = 5");
  });

  it("should evaluate multiplication", async () => {
    const result = await calculatorTool.invoke({ expression: "6 * 7" });
    expect(result).toBe("6 * 7 = 42");
  });

  it("should evaluate division", async () => {
    const result = await calculatorTool.invoke({ expression: "100 / 4" });
    expect(result).toBe("100 / 4 = 25");
  });

  it("should evaluate exponentiation with **", async () => {
    const result = await calculatorTool.invoke({ expression: "2 ** 10" });
    expect(result).toBe("2 ** 10 = 1024");
  });

  it("should evaluate exponentiation with ^", async () => {
    const result = await calculatorTool.invoke({ expression: "2 ^ 10" });
    expect(result).toBe("2 ^ 10 = 1024");
  });

  it("should evaluate parentheses", async () => {
    const result = await calculatorTool.invoke({ expression: "(2 + 3) * 4" });
    expect(result).toBe("(2 + 3) * 4 = 20");
  });

  it("should evaluate sqrt", async () => {
    const result = await calculatorTool.invoke({ expression: "sqrt(144)" });
    expect(result).toBe("sqrt(144) = 12");
  });

  it("should evaluate PI", async () => {
    const result = await calculatorTool.invoke({ expression: "PI * 10" });
    expect(result).toContain("PI * 10 = ");
    expect(parseFloat(result.split("= ")[1])).toBeCloseTo(31.4159, 3);
  });

  it("should handle complex expressions", async () => {
    const result = await calculatorTool.invoke({
      expression: "sqrt(pow(3, 2) + pow(4, 2))",
    });
    expect(result).toContain("= 5");
  });

  it("should reject unknown identifiers", async () => {
    const result = await calculatorTool.invoke({ expression: "process.exit(1)" });
    expect(result).toContain("Error");
  });

  it("should reject empty expressions", async () => {
    const result = await calculatorTool.invoke({ expression: "" });
    expect(result).toContain("Error");
  });

  it("should handle division by zero", async () => {
    const result = await calculatorTool.invoke({ expression: "1 / 0" });
    expect(result).toContain("Error");
  });
});

// ============================================
// Web Search Tool (Stub)
// ============================================

describe("webSearchTool", () => {
  it("should have correct name", () => {
    expect(webSearchTool.name).toBe("web_search");
  });

  it("should return stub message with query info", async () => {
    const result = await webSearchTool.invoke({
      query: "latest AI news",
      maxResults: 3,
    });

    expect(result).toContain("Web search is not configured");
    expect(result).toContain("latest AI news");
    expect(result).toContain("max 3 results");
    expect(result).toContain("Tavily");
  });
});

// ============================================
// Knowledge Search Tool
// ============================================

describe("knowledgeSearchTool", () => {
  it("should return formatted results from retriever", async () => {
    const docs = [
      new Document({
        pageContent: "TypeScript is a typed superset of JavaScript.",
        metadata: { source: "typescript.pdf", page: 1, chunkIndex: 0 },
      }),
      new Document({
        pageContent: "It compiles to plain JavaScript.",
        metadata: { source: "typescript.pdf", page: 1, chunkIndex: 1 },
      }),
    ];

    const retriever = createMockRetriever(docs);
    const tool = createKnowledgeSearchTool(retriever as any);
    const result = await tool.invoke({ query: "What is TypeScript?" });

    expect(result).toContain("Found 2 relevant document(s)");
    expect(result).toContain("typescript.pdf");
    expect(result).toContain("page 1");
    expect(result).toContain("TypeScript is a typed superset");
    expect(result).toContain("compiles to plain JavaScript");
    expect(retriever.invoke).toHaveBeenCalledWith("What is TypeScript?");
  });

  it("should handle no results gracefully", async () => {
    const retriever = createMockRetriever([]);
    const tool = createKnowledgeSearchTool(retriever as any);
    const result = await tool.invoke({ query: "quantum physics" });

    expect(result).toContain("No relevant documents found");
  });

  it("should handle retriever errors gracefully", async () => {
    const retriever = createMockRetriever();
    (retriever.invoke as any).mockRejectedValue(new Error("Connection failed"));

    const tool = createKnowledgeSearchTool(retriever as any);
    const result = await tool.invoke({ query: "test" });

    expect(result).toContain("Error searching knowledge base");
    expect(result).toContain("Connection failed");
  });

  it("should handle missing metadata gracefully", async () => {
    const docs = [
      new Document({
        pageContent: "Some content without metadata.",
        metadata: {},
      }),
    ];

    const retriever = createMockRetriever(docs);
    const tool = createKnowledgeSearchTool(retriever as any);
    const result = await tool.invoke({ query: "test" });

    expect(result).toContain("Unknown source");
    expect(result).toContain("Some content without metadata");
  });
});
