// GitHub Linguist 标准语言配色（与 github.com 保持一致）
const COLORS: Record<string, string> = {
  "1C Enterprise": "#814CCC",
  ABAP: "#E8274B",
  ActionScript: "#882B0F",
  Ada: "#02f88c",
  Agda: "#315665",
  Assembly: "#6E4C13",
  Astro: "#ff5a03",
  AutoHotkey: "#6594b9",
  Bash: "#89e051",
  C: "#555555",
  "C#": "#178600",
  "C++": "#f34b7d",
  Clojure: "#db5855",
  CoffeeScript: "#244776",
  CSS: "#563d7c",
  Crystal: "#000100",
  Cuda: "#3A4E3A",
  Dart: "#00B4AB",
  Dockerfile: "#384d54",
  Elixir: "#6e4a7e",
  Elm: "#60B5CC",
  Erlang: "#B83998",
  "F#": "#b845fc",
  Fortran: "#4d41b1",
  Go: "#00ADD8",
  Groovy: "#4298b8",
  Haskell: "#5e5086",
  HCL: "#844FBA",
  HTML: "#e34c26",
  Java: "#b07219",
  JavaScript: "#f1e05a",
  JSON: "#292929",
  Julia: "#a270ba",
  "Jupyter Notebook": "#DA5B0B",
  Kotlin: "#A97BFF",
  Lua: "#000080",
  Makefile: "#427819",
  Markdown: "#083fa1",
  MATLAB: "#e16737",
  "MDX": "#fcb32c",
  Nim: "#ffc200",
  Nix: "#7e7eff",
  "Objective-C": "#438eff",
  "Objective-C++": "#6866fb",
  OCaml: "#3be133",
  Pascal: "#E3F171",
  Perl: "#0298c3",
  PHP: "#4F5D95",
  PowerShell: "#012456",
  Python: "#3572A5",
  R: "#198CE7",
  Ruby: "#701516",
  Rust: "#dea584",
  Scala: "#c22d40",
  SCSS: "#c6538c",
  Shell: "#89e051",
  Solidity: "#AA6746",
  Svelte: "#ff3e00",
  Swift: "#F05138",
  TeX: "#3D6117",
  TypeScript: "#3178c6",
  "Vim Script": "#199f4b",
  Vue: "#41b883",
  WebAssembly: "#04133b",
  Zig: "#ec915c",
};

// 未收录语言：用名称做稳定哈希取色，保证同一语言颜色始终一致
function fallbackColor(lang: string): string {
  let h = 0;
  for (let i = 0; i < lang.length; i++) {
    h = (h * 31 + lang.charCodeAt(i)) % 360;
  }
  return `hsl(${h}, 55%, 50%)`;
}

export function languageColor(lang: string | null | undefined): string | null {
  if (!lang) return null;
  return COLORS[lang] ?? fallbackColor(lang);
}
