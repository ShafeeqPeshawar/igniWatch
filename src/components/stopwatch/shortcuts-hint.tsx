// A native <details>/<summary> disclosure — discoverable without permanently
// occupying space in the main interface, and fully keyboard/screen-reader
// accessible with no JavaScript required.
export function ShortcutsHint() {
  return (
    <details className="mt-8 text-center text-sm text-foreground-muted">
      <summary className="cursor-pointer select-none transition-colors duration-150 hover:text-foreground">
        Keyboard shortcuts
      </summary>
      <dl className="mx-auto mt-3 grid max-w-xs grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-xs">
        <dt className="font-display tabular-nums text-foreground">Space</dt>
        <dd>Start, pause, or resume</dd>
        <dt className="font-display tabular-nums text-foreground">L</dt>
        <dd>Record a lap while running</dd>
        <dt className="font-display tabular-nums text-foreground">R</dt>
        <dd>Reset once paused</dd>
      </dl>
    </details>
  );
}
