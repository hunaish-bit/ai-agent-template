import { FileText, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { SourceDoc } from "../../lib/api";

interface SourceCitationProps {
  sources: SourceDoc[];
}

export function SourceCitation({ sources }: SourceCitationProps) {
  const [expanded, setExpanded] = useState(false);

  if (sources.length === 0) return null;

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 text-left dark:border-blue-800/50 dark:bg-blue-900/20">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-400"
      >
        <FileText size={12} />
        {sources.length} source{sources.length !== 1 ? "s" : ""} referenced
        {expanded ? <ChevronUp size={12} className="ml-auto" /> : <ChevronDown size={12} className="ml-auto" />}
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-blue-200 px-3 py-2 dark:border-blue-800/50">
          {sources.map((source, i) => (
            <div key={i} className="rounded bg-white p-2 text-xs dark:bg-gray-800">
              <div className="mb-1 flex items-center gap-1 font-medium text-gray-700 dark:text-gray-300">
                <FileText size={10} />
                {source.source}
                {source.page != null && (
                  <span className="text-gray-400"> p.{source.page}</span>
                )}
                {source.chunkIndex != null && (
                  <span className="text-gray-400"> chunk {source.chunkIndex}</span>
                )}
              </div>
              <p className="line-clamp-3 text-gray-600 dark:text-gray-400">
                {source.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
