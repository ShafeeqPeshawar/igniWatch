const THEME_STORAGE_KEY = "igniwatch-theme";

// Runs before hydration so the correct theme class is present on first
// paint — avoids a flash of the wrong theme. Kept tiny and dependency-free;
// this is the one deliberate exception to "no blocking inline scripts"
// because the alternative (a client-only theme) would flash on every load.
const noFlashScript = `
(function () {
  try {
    var stored = localStorage.getItem("${THEME_STORAGE_KEY}");
    var theme = stored === "light" || stored === "dark"
      ? stored
      : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
  } catch (e) {}
})();
`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />;
}

export { THEME_STORAGE_KEY };
