import { languageColor } from "../lib/langColors";

const LABELS: Record<string, string> = {
  all: "全部",
  python: "Python",
  typescript: "TypeScript",
  javascript: "JavaScript",
  rust: "Rust",
  go: "Go",
  java: "Java",
  cpp: "C++",
};

// 筛选项 key 与 GitHub 语言名的映射（用于取色）
const CANONICAL: Record<string, string> = {
  python: "Python",
  typescript: "TypeScript",
  javascript: "JavaScript",
  rust: "Rust",
  go: "Go",
  java: "Java",
  cpp: "C++",
};

interface Props {
  languages: string[];
  value: string;
  onChange: (lang: string) => void;
}

export default function LanguageFilter({ languages, value, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {languages.map((lang) => {
        const active = value === lang;
        const color = languageColor(CANONICAL[lang]);
        return (
          <button
            key={lang}
            onClick={() => onChange(lang)}
            className={
              active
                ? "inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-gray-900"
                : "inline-flex items-center gap-1.5 rounded-md bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            }
          >
            {color && (
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                style={{ backgroundColor: color }}
              />
            )}
            {LABELS[lang] ?? lang}
          </button>
        );
      })}
    </div>
  );
}
