export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export type BoardThemeId = "sandalwood" | "ink-paper" | "celadon";

export interface BoardThemeOption {
  readonly id: BoardThemeId;
  readonly label: string;
  readonly description: string;
}

export const BOARD_THEMES: ReadonlyArray<BoardThemeOption> = [
  {
    id: "sandalwood",
    label: "经典檀木",
    description: "温润紫檀与花梨木纹，传统红黑对比鲜明",
  },
  {
    id: "ink-paper",
    label: "宣纸水墨",
    description: "素雅古宣纸韵，朱砂红印与徽墨黑子",
  },
  {
    id: "celadon",
    label: "竹韵青瓷",
    description: "龙泉青瓷玉质棋盘，清朗护眼低疲劳",
  },
];

export function isValidBoardTheme(value: string | null | undefined): value is BoardThemeId {
  return value === "sandalwood" || value === "ink-paper" || value === "celadon";
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return preference;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function watchSystemTheme(onChange: (prefersDark: boolean) => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = (event: MediaQueryListEvent) => {
    onChange(event.matches);
  };

  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }

  media.addListener(handler);
  return () => media.removeListener(handler);
}

export function applyThemeToDocument(theme: ResolvedTheme): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function applyBoardThemeToDocument(boardTheme: BoardThemeId): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.dataset.boardTheme = boardTheme;
}
