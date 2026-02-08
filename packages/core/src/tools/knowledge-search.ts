import { DynamicStructuredTool } from "@langchain/core/tools";
import type { BaseRetrieverInterface } from "@langchain/core/retrievers";
import { z } from "zod";

// ============================================
// Knowledge Search Tool (Primary RAG Tool)
// ============================================

/**
 * Creates a tool that searches the vector store knowledge base.
 *
 * This is the **primary tool** for the RAG agent. It takes a user query,
 * retrieves the most relevant document chunks from ChromaDB, and returns
 * them formatted with source metadata.
 *
 * The tool is created as a factory because it needs a retriever instance,
 * which depends on the vector store being initialized.
 *
 * @param retriever - A LangChain retriever (from ChromaDB or any vector store)
 * @returns A `DynamicStructuredTool` ready to be added to the agent
 */
export function createKnowledgeSearchTool(
  retriever: BaseRetrieverInterface,
): DynamicStructuredTool {
  return new DynamicStructuredTool({
    name: "knowledge_search",
    description:
      "Search the knowledge base for information relevant to the user's question. " +
      "Use this tool whenever you need to find specific facts, context, or details " +
      "from the ingested documents. Returns the most relevant document chunks with " +
      "their source information.",
    schema: z.object({
      query: z
        .string()
        .describe(
          "The search query to find relevant information. Be specific and use " +
          "keywords related to what you're looking for.",
        ),
    }),
    func: async ({ query }): Promise<string> => {
      try {
        const docs = await retriever.invoke(query);

        if (docs.length === 0) {
          return "No relevant documents found in the knowledge base for this query.";
        }

        // Format results with source metadata
        const formattedResults = docs.map((doc, index) => {
          const source = doc.metadata?.source ?? "Unknown source";
          const page = doc.metadata?.page != null ? ` (page ${doc.metadata.page})` : "";
          const chunk = doc.metadata?.chunkIndex != null ? ` [chunk ${doc.metadata.chunkIndex}]` : "";

          return [
            `--- Result ${index + 1} ---`,
            `Source: ${source}${page}${chunk}`,
            `Content: ${doc.pageContent}`,
          ].join("\n");
        });

        return [
          `Found ${docs.length} relevant document(s):`,
          "",
          ...formattedResults,
        ].join("\n");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return `Error searching knowledge base: ${message}`;
      }
    },
  });
}
