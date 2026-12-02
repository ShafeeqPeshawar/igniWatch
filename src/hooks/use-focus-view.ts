"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Pure decision for wrapping Tab/Shift+Tab around the ends of a focus trap.
 * Returns the element to move focus to, or null if the key press should be
 * left alone (i.e. the browser's default Tab behavior is already correct).
 * Extracted from the hook below so this logic — the actual behavior change
 * being verified in this pass — can be unit tested without a DOM.
 */
export function getFocusWrapTarget<T>(
  activeElement: T | null,
  first: T,
  last: T,
  shiftKey: boolean,
): T | null {
  if (shiftKey && activeElement === first) return last;
  if (!shiftKey && activeElement === last) return first;
  return null;
}

/**
 * Drives a distraction-free "focus view" for a single element: the real
 * Fullscreen API where available (must be requested from a user gesture,
 * which callers satisfy by invoking `toggle`/`enter` directly from an
 * onClick handler), falling back to an in-page fixed overlay where it isn't
 * (notably iOS Safari, which has no Fullscreen API for arbitrary elements).
 * This is a page-local expanded view, not OS-level always-on-top — no
 * browser API can provide that.
 */
export type FocusViewMechanism = "fullscreen" | "overlay";

export function useFocusView(containerRef: RefObject<HTMLElement | null>) {
  // Which mechanism is showing the focus view, or null when it's closed.
  // Callers style the two differently: real fullscreen shows only the
  // element (nothing of the page behind it), while the in-page overlay sits
  // on top of the still-rendered page.
  const [mechanism, setMechanism] = useState<FocusViewMechanism | null>(null);
  const isFocusView = mechanism !== null;
  const setIsFocusView = useCallback((open: boolean) => setMechanism(open ? "overlay" : null), []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setMechanism(document.fullscreenElement ? "fullscreen" : null);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const enter = useCallback(() => {
    const element = containerRef.current;
    if (element?.requestFullscreen) {
      element.requestFullscreen().catch(() => {
        // Unsupported or denied (e.g. iOS Safari) — fall back to the
        // in-page overlay instead of failing with no visible effect.
        setIsFocusView(true);
      });
    } else {
      setIsFocusView(true);
    }
  }, [containerRef, setIsFocusView]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      setIsFocusView(false);
    }
  }, [setIsFocusView]);

  const toggle = useCallback(() => {
    if (isFocusView) exit();
    else enter();
  }, [isFocusView, enter, exit]);

  useEffect(() => {
    if (!isFocusView) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") exit();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFocusView, exit]);

  // Keyboard focus management: always capture and restore focus to whatever
  // launched focus view (typically the toggle button itself), regardless of
  // mechanism. Only *trap* Tab manually for the in-page fallback — real
  // Fullscreen already confines interaction to the fullscreen element's
  // subtree natively, so trapping again there would be redundant.
  useEffect(() => {
    if (!isFocusView) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const container = containerRef.current;
    const isNativeFullscreen = Boolean(document.fullscreenElement);

    let removeKeydown: (() => void) | undefined;

    if (container && !isNativeFullscreen) {
      const getFocusable = () =>
        Array.from(
          container.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.offsetParent !== null);

      (getFocusable()[0] ?? container).focus();

      const handleTab = (event: KeyboardEvent) => {
        if (event.key !== "Tab") return;
        const focusable = getFocusable();
        if (focusable.length === 0) return;

        const target = getFocusWrapTarget<HTMLElement>(
          document.activeElement as HTMLElement | null,
          focusable[0],
          focusable[focusable.length - 1],
          event.shiftKey,
        );
        if (target) {
          event.preventDefault();
          target.focus();
        }
      };

      container.addEventListener("keydown", handleTab);
      removeKeydown = () => container.removeEventListener("keydown", handleTab);
    }

    return () => {
      removeKeydown?.();
      previouslyFocused?.focus();
    };
  }, [isFocusView, containerRef]);

  return { isFocusView, isOverlay: mechanism === "overlay", toggle };
}

/**
 * Background for the focus view container. Real fullscreen keeps the plain
 * opaque page colour (there's no page behind it to show). The in-page
 * overlay gets `focus-overlay-backdrop` (globals.css): a translucent page
 * colour with a subtle backdrop blur, so the page shows softly behind the
 * timer. That class falls back to the same plain colour where blur isn't
 * supported or reduced transparency is requested. The blur applies only to
 * what's behind the container, never to the timer or its controls.
 */
export function focusViewBackgroundClass(isOverlay: boolean): string {
  return isOverlay ? "focus-overlay-backdrop" : "bg-background";
}
