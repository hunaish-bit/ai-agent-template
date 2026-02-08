import { Wrench, Loader2, Check } from "lucide-react";
import { useState } from "react";
import type { ToolCall } from "../../hooks/useChat";

interface ToolCallCardProps {
  toolCall: ToolCall;
}

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="cursor-pointer rounded-lg border border-gray-200 bg-gray-50 text-left text-xs dark:border-gray-700 dark:bg-gray-800/50"
      onClick={() => setExpanded(!expanded)}
    >
      <div className="flex items-center gap-2 px-3 py-2">
        {toolCall.status === "running" ? (
          <Loader2 size={12} className="shrink-0 animate-spin text-blue-500" />
        ) : (
          <Check size={12} className="shrink-0 text-green-500" />
        )}
        <Wrench size={12} className="shrink-0 text-gray-400" />
        <span className="font-mono font-medium text-gray-700 dark:text-gray-300">
          {toolCall.name}
        </span>
        <span className="text-gray-400">
          {toolCall.status === "running" ? "running..." : "done"}
        </span>
      </div>

      {expanded && (
        <div className="space-y-2 border-t border-gray-200 px-3 py-2 dark:border-gray-700">
          <div>
            <span className="font-semibold text-gray-500 dark:text-gray-400">Input:</span>
            <pre className="mt-1 overflow-x-auto rounded bg-gray-100 p-2 text-gray-700 dark:bg-gray-900 dark:text-gray-300">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>
          {toolCall.output && (
            <div>
              <span className="font-semibold text-gray-500 dark:text-gray-400">Output:</span>
              <pre className="mt-1 max-h-40 overflow-auto rounded bg-gray-100 p-2 text-gray-700 dark:bg-gray-900 dark:text-gray-300">
                {toolCall.output.slice(0, 500)}
                {toolCall.output.length > 500 ? "..." : ""}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
