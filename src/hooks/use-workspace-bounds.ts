"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import type { WorkspaceBounds } from "@/lib/workspace/workspace-geometry";

const UNMEASURED_BOUNDS: WorkspaceBounds = { widthPx: 0, heightPx: 0 };

/**
 * Measures `containerRef`'s content box only while `active` is true — the
 * Stopwatch Focus Workspace only ever needs real bounds while its
 * container is on screen (Focus view active), so the observer connects on
 * entry and disconnects on exit rather than running for the component's
 * whole lifetime. `useLayoutEffect` (not `useEffect`) avoids a one-frame
 * flash of unpositioned content; this is safe here specifically because
 * the caller (`WorkspaceWidget`) only ever mounts once Focus view is
 * already active, which — per `useFocusView` — is never true during
 * server rendering or the first client render, so this hook's body never
 * actually runs during SSR/hydration despite the API name.
 *
 * Returns `{ widthPx: 0, heightPx: 0 }` before the first measurement — a
 * deliberately inert value callers must treat as "not ready yet", not a
 * real zero-sized workspace.
 */
export function useWorkspaceBounds(containerRef: RefObject<HTMLElement | null>, active: boolean): WorkspaceBounds {
  const [bounds, setBounds] = useState<WorkspaceBounds>(UNMEASURED_BOUNDS);

  useLayoutEffect(() => {
    if (!active) return;

    const element = containerRef.current;
    if (!element) return;

    const measure = () => {
      const rect = element.getBoundingClientRect();
      setBounds({ widthPx: rect.width, heightPx: rect.height });
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, containerRef]);

  return bounds;
}
