import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "servas_theme_mode";
const THEME_CHANGE_EVENT = "servas:theme-change";

function getSavedThemeMode(): ThemeMode | null {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage access errors (private mode / restricted WebView)
  }
  return null;
}

function getSystemThemeMode(): ThemeMode {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function getInitialThemeMode(): ThemeMode {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light" || attr === "dark") return attr;
  }
  return getSavedThemeMode() ?? getSystemThemeMode();
}

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === "undefined") return;

  document.documentElement.setAttribute("data-theme", mode);
  document.documentElement.style.colorScheme = mode;

  const colorSchemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.content = mode;
  }

  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.content = mode === "dark" ? "#110E0C" : "#2C1A10";
  }
}

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getInitialThemeMode());

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const next = (event as CustomEvent<ThemeMode>).detail;
      if (next === "light" || next === "dark") {
        setThemeModeState(next);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === "light" || event.newValue === "dark")) {
        setThemeModeState(event.newValue);
        applyThemeMode(event.newValue);
      }
    };

    const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    const handleSystemChange = (event: MediaQueryListEvent) => {
      // Only follow OS changes automatically if the user has not chosen a preference manually
      if (getSavedThemeMode() === null) {
        const next: ThemeMode = event.matches ? "dark" : "light";
        setThemeModeState(next);
        applyThemeMode(next);
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener("storage", handleStorage);
    mediaQuery?.addEventListener?.("change", handleSystemChange);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener("storage", handleStorage);
      mediaQuery?.removeEventListener?.("change", handleSystemChange);
    };
  }, []);

  const setThemeMode = useCallback((next: ThemeMode) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
    applyThemeMode(next);
    setThemeModeState(next);
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: next }));
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeMode(themeMode === "dark" ? "light" : "dark");
  }, [themeMode, setThemeMode]);

  return {
    themeMode,
    isDark: themeMode === "dark",
    setThemeMode,
    toggleThemeMode,
  };
}
