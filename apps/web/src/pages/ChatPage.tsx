import { Header } from "../components/layout/Header";
import { MessageList } from "../components/chat/MessageList";
import { ChatInput } from "../components/chat/ChatInput";
import { useChat } from "../hooks/useChat";
import { Trash2 } from "lucide-react";

export function ChatPage() {
  const { messages, isLoading, sendMessage, stopStreaming, clearMessages } = useChat();

  return (
    <div className="flex h-full flex-col">
      <Header title="Chat">
        {messages.length > 0 && (
          <button
            onClick={clearMessages}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-gray-500 transition-colors hover:bg-gray-100 hover:text-red-500 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-red-400"
          >
            <Trash2 size={14} />
            Clear
          </button>
        )}
      </Header>

      <MessageList messages={messages} />

      <ChatInput
        onSend={sendMessage}
        onStop={stopStreaming}
        isLoading={isLoading}
      />
    </div>
  );
}
