import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useState } from "react";
import { Sidebar } from "./components/layout/Sidebar";
import { ChatPage } from "./pages/ChatPage";
import { KnowledgeBasePage } from "./pages/KnowledgeBasePage";
import { useTheme } from "./hooks/useTheme";
import { X } from "lucide-react";

function App() {
  const { theme, toggle } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <BrowserRouter>
      <div className="flex h-screen bg-white dark:bg-gray-950">
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/50 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <div
          className={`fixed inset-y-0 left-0 z-40 transform transition-transform lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="relative h-full">
            <Sidebar theme={theme} onToggleTheme={toggle} />
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute right-2 top-2 rounded-lg p-1 text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-800 lg:hidden"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Main content */}
        <main className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<ChatPage />} />
            <Route path="/knowledge" element={<KnowledgeBasePage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
