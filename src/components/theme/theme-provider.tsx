"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { THEME_STORAGE_KEY } from "./theme-script";

type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const DEFAULT_THEME: Theme = "light";

/**
 * Only ever called from the mount-time restoration effect below, where
 * `document` is always available (effects never run during SSR).
 * `ThemeScript` (./theme-script.tsx) has already applied the real
 * theme — from the stored preference, or the system
 * `prefers-color-scheme` fallback — to `<html>`'s class list before
 * hydration even starts; this just reads that decision back so this
 * provider's own React state matches it, rather than re-deriving it a
 * second time. Exported for direct unit testing against a fake
 * `document`.
 */
export function readInitialTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Deterministic, identical on the server and on the client's very
  // first render — the hydration-mismatch fix (Phase 9F). Reading
  // `document.documentElement`'s class list here (as this used to) let
  // the browser's first render reflect a real stored/system theme while
  // the server render never could, which produced a genuine, structural
  // hydration mismatch in ThemeToggle (a different icon component and
  // different aria-label/aria-pressed depending on `theme`) on every
  // single page, for any user whose effective theme was dark. The real
  // theme is restored just below, once mounted — ThemeScript's own
  // inline, blocking <head> script still applies the correct *visual*
  // theme before hydration even starts, so none of this introduces a
  // flash; only this provider's own React state (which only
  // ThemeToggle's icon/label/aria-pressed actually depend on) needed
  // the fix.
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  // See use-completion-sound.ts's identical `hasRestored` pattern for
  // the full rationale, including why this must be ordinary React
  // state and not a ref (a ref would not be safe under React Strict
  // Mode's extra effect setup cycle).
  const [hasRestored, setHasRestored] = useState(false);

  // react-hooks/set-state-in-effect flags this; see
  // use-completion-sound.ts's identical restoration effect for why that
  // guidance doesn't fit a one-time "read the real value once after
  // mount" sync from a source (the DOM) with no same-tab subscribe
  // mechanism.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(readInitialTheme());
    setHasRestored(true);
  }, []);

  // Guarded the same way use-completion-sound.ts's persistence effects
  // are: without this, this effect's own mount-time run (closing over
  // DEFAULT_THEME above) would overwrite a genuinely different saved
  // theme before the restoration effect above has had a chance to land.
  useEffect(() => {
    if (!hasRestored) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage may be unavailable (private browsing, disabled storage).
      // Theme still applies for the current page load.
    }
  }, [theme, hasRestored]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }, []);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
