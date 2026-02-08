import { Menu } from "lucide-react";
import type { ReactNode } from "react";

interface HeaderProps {
  title: string;
  onMenuClick?: () => void;
  children?: ReactNode;
}

export function Header({ title, onMenuClick, children }: HeaderProps) {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-950">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 lg:hidden"
      >
        <Menu size={20} />
      </button>
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
      {children}
    </header>
  );
}
