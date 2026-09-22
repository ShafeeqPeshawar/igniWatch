// Shared base visual language for every Focus Workspace manipulation
// control — Move, Resize, Lock, Reset Layout — a single source of truth
// so the four read as one coherent control family (consistent hit
// target, border, surface, icon scale, hover/focus treatment) rather
// than four independently hand-tuned buttons that can drift apart. Human
// review (Phase 6F3.1) found the original Move/Lock too delicate and
// Resize/Reset too subtle to notice at larger workspace sizes; each
// control still supplies its own position offset (a corner/edge className
// suffix) and its own icon.
export const WORKSPACE_CONTROL_BUTTON_CLASSES =
  "absolute hidden h-9 w-9 touch-none items-center justify-center rounded-full border border-border bg-surface text-foreground-muted shadow-sm transition-colors duration-150 hover:border-accent/40 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:flex";

export const WORKSPACE_CONTROL_ICON_CLASSES = "h-4 w-4";
