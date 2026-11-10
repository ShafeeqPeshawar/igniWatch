"use client";

import { Pause, Play, RefreshCw, RotateCcw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CountdownStatus } from "@/lib/timing/countdown";

type CountdownControlsProps = {
  status: CountdownStatus;
  size?: "default" | "focus";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onRestart: () => void;
};

type Action = { label: string; Icon: LucideIcon; onClick: () => void };

// Every label the primary button can ever show, across every status —
// stacked in the same grid cell (see StackedLabel) so the button's own
// width is always "the widest of these," never "whichever one happens to
// be active right now."
const PRIMARY_LABELS = ["Start", "Pause", "Resume", "Restart"] as const;

// The right secondary slot's two possible labels ("Reset" when paused,
// "Set new timer" when completed) — stacked for the identical reason:
// the slot's own width must not depend on which one is currently active,
// or switching between paused and completed would itself reintroduce a
// width shift.
const RIGHT_SECONDARY_LABELS = ["Reset", "Set new timer"] as const;

// The left secondary slot only ever shows one real label ("Restart",
// when paused) — still routed through the same stacking mechanism so an
// inert render (nothing active) reserves exactly the same width as an
// active one, via the identical, single mechanism every slot uses.
const LEFT_SECONDARY_LABELS = ["Restart"] as const;

/**
 * Renders every candidate label pinned to the same single grid cell
 * (`col-start-1 row-start-1` on all of them — the same stacked-invisible-
 * siblings technique already proven in this codebase for the identical
 * problem, `AmbientPlayerControls`' Mute/Unmute button, Phase 8F), with
 * only the active one visible. The cell's own size is therefore always
 * "the widest candidate," constant regardless of which one (if any) is
 * currently showing — `active === null` (no candidate matches) makes
 * every candidate `invisible` at once, which is exactly the inert-slot
 * case: the text disappears but the space it would have occupied does
 * not.
 */
function StackedLabel({ candidates, active }: { candidates: readonly string[]; active: string | null }) {
  return (
    <span className="grid">
      {candidates.map((candidate) => (
        <span key={candidate} className={`col-start-1 row-start-1 ${candidate === active ? "" : "invisible"}`}>
          {candidate}
        </span>
      ))}
    </span>
  );
}

/**
 * A secondary control slot that is *always* rendered, at *always* the
 * same size, whether or not the current status has a real action for it
 * — this is the actual fix for the reported layout-stability bug (see
 * the comment above `CountdownControls` for the full root-cause
 * analysis). `action === null` means this slot doesn't apply to the
 * current status: the button renders fully `invisible` (not merely
 * dimmed/`disabled`, matching this component's original "a control a
 * user can never use right now is noise" intent — it must look like
 * nothing is there, not like a disabled button is there) and is pulled
 * out of both the tab order (`tabIndex={-1}`) and the accessibility tree
 * (`aria-hidden="true"`) — required together, since an `aria-hidden`
 * element left focusable is itself an accessibility bug (a keyboard user
 * could still tab to something assistive tech is told doesn't exist).
 * `pointer-events-none` is the third, belt-and-suspenders guard: even
 * though the slot has no visible affordance and no attached handler to
 * trigger, a stray click on its (still laid-out, just invisible) area
 * can't do anything either way.
 */
function SecondarySlot({
  action,
  labelCandidates,
  Icon,
  size,
}: {
  action: Action | null;
  labelCandidates: readonly string[];
  Icon: LucideIcon;
  size: string;
}) {
  const inert = action === null;
  return (
    <Button
      variant="ghost"
      onClick={action?.onClick}
      aria-hidden={inert ? "true" : undefined}
      tabIndex={inert ? -1 : undefined}
      className={`shrink-0 rounded-full hover:bg-background active:scale-95 ${size} ${inert ? "invisible pointer-events-none" : ""}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <StackedLabel candidates={labelCandidates} active={action?.label ?? null} />
    </Button>
  );
}

// The visible control set adapts to what's actually usable in each state,
// rather than always showing three slots with some permanently disabled —
// a control a user can never use right now is noise, not stability:
// - configuring / running: only the one action that matters (Start / Pause).
// - paused: both Restart and Reset, since both are genuinely valid there.
// - completed: exactly two unambiguous actions — run it again (Restart,
//   now the primary action) or set a new one ("Set new timer") — replacing
//   the earlier Restart + Start + Reset trio, where "Start" did nothing
//   (the engine only starts from configuring) and the set was ambiguous.
//
// **Layout-stability fix.** The first attempt at this fix only made the
// primary button's own label stable-width and patched the wrapper's own
// height to match the "with capsule" branch — it did not address the
// wrapper's *width*, which still changed because the left/right secondary
// buttons were conditionally mounted or unmounted entirely. Since this
// row is centered as a unit, a row that's sometimes 1 button wide and
// sometimes 3 buttons wide moves the primary button itself whenever the
// row's own width changes — confirmed as the real, previously-missed
// cause of "the Pause/Resume button still changes its horizontal
// position" even after the first fix. The actual, complete fix: both
// secondary slots are now *always* rendered, at a constant size, via
// `SecondarySlot` above — present-but-invisible-and-inert when a status
// has no real action for that slot, active when it does. The wrapper's
// own box (width and height alike) is therefore identical across every
// status, by construction, rather than recomputed per status and hoped
// to match. The bordered "capsule" chrome (border/background/shadow)
// still only *visually* appears when there's a genuine multi-button
// group to frame (`hasSecondaryChrome`) — exactly preserving the
// original "don't wrap a lone button in a visibly empty capsule" intent
// — but its padding is now unconditional, so the capsule's presence or
// absence changes only what's drawn, never the box's own dimensions.
export function CountdownControls({
  status,
  size = "default",
  onStart,
  onPause,
  onResume,
  onReset,
  onRestart,
}: CountdownControlsProps) {
  // Every width below is a *fixed* width (`w-*`), not a `min-w-*` floor —
  // see the layout-stability comment on CountdownControls for why a
  // minimum was the residual source of sub-pixel instability even after
  // stacking every label in the same grid cell. Each value is sized with
  // deliberate headroom above its own widest real content (verified
  // against this round's Chrome measurements for the primary button;
  // estimated, not measured, for the secondary slots — flagged in the
  // implementation report as needing a human visual check for "Set new
  // timer" specifically, the longest secondary label).
  //
  // **Alignment fix.** The left and right secondary slots previously used
  // two *different* fixed widths (`w-32`/`w-36` left, sized only for
  // "Restart"; `w-48`/`w-52` right, sized for the longer "Set new timer").
  // Since both slots are always rendered — present-but-inert when a
  // status has no real action for that side, per `SecondarySlot` above —
  // that width difference shifted the primary button's own horizontal
  // centre away from the wrapper's true centre by exactly half the
  // difference between the two widths, identically across every status
  // (Start, Pause, Resume, Restart), because the asymmetry lived in these
  // fixed tokens, not in anything status-dependent. The fix is to give
  // both slots the *same* width — centering a flex child between two
  // equal-width siblings always lands it on the row's true centre,
  // regardless of the shared value chosen. Matched to the wider (right)
  // value rather than the narrower one: shrinking the right slot to the
  // left slot's width would risk clipping "Set new timer", while
  // widening the left slot only adds harmless reserved space around the
  // short "Restart" label.
  const secondarySize = size === "focus" ? "h-16 w-52 px-7" : "h-14 w-48 px-6";
  const primarySize = size === "focus" ? "h-24 w-52 px-12 text-lg" : "h-20 w-44 px-10 text-base";

  // **Mobile overflow fix.** Matching both secondary slots to the wider
  // width above (the alignment fix) made the desktop row's total content
  // wider than it was before — left(192/208px) + gap + primary(176/208px)
  // + gap + right(192/208px) + padding comes to roughly 580-650px. Manual
  // Chrome DevTools testing at 320×810 confirmed this overflows the
  // viewport (no `overflow-x: hidden` anywhere in this app, so the excess
  // renders as real horizontal clipping, not just a layout curiosity).
  // Narrowing the shared width back down isn't an option without
  // reopening the centering bug (a desktop-only concern) or clipping
  // "Set new timer".
  //
  // Below `sm:` (640px), this now renders a completely separate,
  // vertically-stacked arrangement instead of the equal-width row: the
  // primary button alone, centered, and — only when at least one
  // secondary action genuinely applies to the current status — a second,
  // independently-centered row of plain, visibly-labeled buttons beneath
  // it. This exactly mirrors `PomodoroControls`' own stacked-row mobile
  // fix (see that file's "Responsive arrangement fix"/"Mobile
  // refinement" comments), with one deliberate difference: Pomodoro's
  // desktop row conditionally mounts each secondary slot (omitting the
  // left one entirely for "completed"), which only stays centered there
  // because Pomodoro's own "completed" state happens to have no right-
  // only asymmetry problem. Countdown's "completed" state has a real
  // right secondary ("Set new timer") and no left one, so conditionally
  // un-mounting the left slot on desktop would reopen exactly the
  // off-center bug the equal-width fix above just solved. The desktop row
  // below is therefore left untouched — both slots still always render,
  // at the same shared width, unconditionally — and only a new, separate
  // mobile block is added beneath `sm:`.
  //
  // `hidden`/`flex sm:hidden` (not a shared block with CSS `order`) is
  // used for the same reason Pomodoro used it: tab order follows DOM
  // order, and `display: none` removes whichever block isn't currently
  // showing from both the accessibility tree and the tab order entirely,
  // so there's never a duplicate or mismatched focus stop at any width.
  let primary: Action;
  let leftSecondary: Action | null = null;
  let rightSecondary: Action | null = null;
  let hasSecondaryChrome = false;

  if (status === "running") {
    primary = { label: "Pause", Icon: Pause, onClick: onPause };
  } else if (status === "paused") {
    primary = { label: "Resume", Icon: Play, onClick: onResume };
    leftSecondary = { label: "Restart", Icon: RefreshCw, onClick: onRestart };
    rightSecondary = { label: "Reset", Icon: RotateCcw, onClick: onReset };
    hasSecondaryChrome = true;
  } else if (status === "completed") {
    primary = { label: "Restart", Icon: RefreshCw, onClick: onRestart };
    rightSecondary = { label: "Set new timer", Icon: RotateCcw, onClick: onReset };
    hasSecondaryChrome = true;
  } else {
    primary = { label: "Start", Icon: Play, onClick: onStart };
  }

  // Padding, border *width*, and the wrapper's own height are now all
  // unconditional — only the border's *colour* and the background/shadow
  // stay conditional on `hasSecondaryChrome`. A conditionally-*present*
  // border (as opposed to a conditionally-coloured one) was a second,
  // previously-missed contributor to the reported instability: for a box
  // with no explicit height, border width adds to the auto-computed
  // total regardless of box-sizing (border-box only constrains a box
  // against an *explicit* width/height, which this wrapper previously
  // didn't have) — so toggling the border on and off was silently
  // changing the wrapper's own height (and, via its left edge, the
  // primary button's X position) by the border's width on top of
  // everything else. The explicit `h-24`/`h-28` below makes the wrapper's
  // total height immune to this (and to any other auto-sizing
  // contributor) by construction: with `box-sizing: border-box` (this
  // project's global Preflight default) and an *explicit* height, the
  // box is exactly that pixel value no matter what padding/border it
  // contains — not "probably the same," but structurally guaranteed.
  const wrapperHeight = size === "focus" ? "h-28" : "h-24";
  // `hidden sm:inline-flex` — this row (and its equal-width slots) is now
  // desktop-only; see the "Mobile overflow fix" comment above for why a
  // separate mobile block (below) replaces it instead of narrowing it.
  const wrapperClasses = `hidden sm:inline-flex sm:items-center gap-1 rounded-full border p-2 ${wrapperHeight} ${
    hasSecondaryChrome ? "border-border bg-surface shadow-sm" : "border-transparent"
  }`;

  // Shared by both arrangements below — every status's action/label/icon
  // logic above is unaffected by which one is currently visible.
  const primaryButton = (
    <Button onClick={primary.onClick} className={`shrink-0 rounded-full active:scale-95 ${primarySize}`}>
      <primary.Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <StackedLabel candidates={PRIMARY_LABELS} active={primary.label} />
    </Button>
  );

  // Only the real actions — never an inert placeholder. Unlike the
  // desktop row (where an invisible placeholder keeps every status
  // width-matched against the others), this row is independently
  // centered beneath the primary button with nothing positioned below
  // it, so there's no stability reason to reserve space for an action
  // that doesn't apply to the current status.
  const mobileSecondaryActions = [leftSecondary, rightSecondary].filter(
    (action): action is Action => action !== null,
  );

  return (
    <div className="mt-8">
      {/* Mobile (below `sm:`): primary button alone, centered; a second,
          independently-centered row of plainly-labeled buttons appears
          beneath it only when the current status has a real secondary
          action. */}
      <div className="flex sm:hidden flex-col items-center gap-3">
        {primaryButton}
        {mobileSecondaryActions.length > 0 && (
          <div className="flex items-center justify-center gap-2">
            {mobileSecondaryActions.map((action) => (
              <Button
                key={action.label}
                variant="ghost"
                onClick={action.onClick}
                className="shrink-0 rounded-full active:scale-95"
              >
                <action.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {action.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop (`sm:` and up): the original equal-width three-slot row,
          unchanged. */}
      <div className={wrapperClasses}>
        <SecondarySlot action={leftSecondary} labelCandidates={LEFT_SECONDARY_LABELS} Icon={RefreshCw} size={secondarySize} />

        {primaryButton}

        <SecondarySlot action={rightSecondary} labelCandidates={RIGHT_SECONDARY_LABELS} Icon={RotateCcw} size={secondarySize} />
      </div>
    </div>
  );
}
