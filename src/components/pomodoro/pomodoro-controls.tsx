"use client";

import { Pause, Play, RefreshCw, RotateCcw, SkipForward, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PomodoroPhase, PomodoroStatus } from "@/lib/timing/pomodoro";

type PomodoroControlsProps = {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  size?: "default" | "focus";
  /** False while the Custom plan editor has an unresolved invalid/empty field — disables only the "Start" case, never Pause/Resume/Skip/Restart/etc. */
  canStart?: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onBeginNext: () => void;
  onSkip: () => void;
  onEnd: () => void;
  onRestart: () => void;
};

type Action = { label: string; Icon: LucideIcon; onClick: () => void };

const PHASE_WORD: Record<PomodoroPhase, string> = {
  focus: "Focus",
  "short-break": "Break",
  "long-break": "Long Break",
};

// Every label the primary button can ever show, across every status —
// stacked in the same grid cell (see StackedLabel) so the button's own
// width is always "the widest of these," never "whichever one happens to
// be active right now." "Start Long Break" is the widest by a wide
// margin — the primary button's fixed width below is sized for it.
const PRIMARY_LABELS = ["Start", "Pause", "Resume", "Start Focus", "Start Break", "Start Long Break", "Restart"] as const;

// The left secondary slot only ever shows one real label ("Skip," when
// paused) — routed through the same stacking mechanism as every other
// slot so an inert render reserves exactly the same width as an active
// one.
const LEFT_SECONDARY_LABELS = ["Skip"] as const;

// The right secondary slot's three possible labels ("Skip" when running
// or awaiting-start; "End session" when paused; "New session" when
// completed) — stacked for the identical reason: the slot's own width
// must not depend on which one is currently active, or switching between
// any of these statuses would itself reintroduce a width shift.
const RIGHT_SECONDARY_LABELS = ["Skip", "End session", "New session"] as const;

/**
 * Renders every candidate label pinned to the same single grid cell
 * (`col-start-1 row-start-1` on all of them — the same stacked-invisible-
 * siblings technique already proven in this codebase for the identical
 * problem, `AmbientPlayerControls`' Mute/Unmute button (Phase 8F) and
 * `CountdownControls`' primary/secondary buttons), with only the active
 * one visible. The cell's own size is therefore always "the widest
 * candidate," constant regardless of which one (if any) is currently
 * showing — `active === null` (no candidate matches) makes every
 * candidate `invisible` at once, which is exactly the inert-slot case:
 * the text disappears but the space it would have occupied does not.
 *
 * `whitespace-nowrap` on every candidate is load-bearing, not cosmetic:
 * without it, a *hidden* candidate that's too wide for its flex item's
 * available space (e.g. "Start Long Break" squeezed into a narrow mobile
 * button) wraps onto multiple lines — `invisible` still reserves that
 * wrapped height, inflating this shared grid cell for every candidate,
 * including short, single-line ones that would never wrap on their own.
 * That's what made an *active* short label (e.g. "Pause") render near the
 * top of an accidentally multi-line-tall cell instead of centred within
 * it — confirmed via DevTools measurement (32px actual vs. ~16px
 * expected for one line). Forcing one line here instead relies on the
 * caller sizing the button wide enough that the widest candidate doesn't
 * need to wrap in the first place (see `primarySize` below) — `nowrap`
 * alone would just trade invisible wrapping for invisible horizontal
 * overflow if that weren't also true.
 */
function StackedLabel({ candidates, active }: { candidates: readonly string[]; active: string | null }) {
  return (
    <span className="grid">
      {candidates.map((candidate) => (
        <span
          key={candidate}
          className={`col-start-1 row-start-1 whitespace-nowrap ${candidate === active ? "" : "invisible"}`}
        >
          {candidate}
        </span>
      ))}
    </span>
  );
}

/**
 * A secondary control slot that is *always* rendered, at *always* the
 * same size, whether or not the current status has a real action for it
 * — this is the fix for the reported layout-stability bug (see the
 * comment above `PomodoroControls` for the full root-cause analysis,
 * mirroring `CountdownControls`' identical fix exactly). `action === null`
 * means this slot doesn't apply to the current status: the button
 * renders fully `invisible` (not merely dimmed/`disabled` — matching
 * this component's original "a control a user can never use right now is
 * noise" intent) and is pulled out of both the tab order
 * (`tabIndex={-1}`) and the accessibility tree (`aria-hidden="true"`) —
 * required together, since an `aria-hidden` element left focusable is
 * itself an accessibility bug. `pointer-events-none` is the third,
 * belt-and-suspenders guard. The icon shown is always the *active*
 * action's own icon (`SkipForward` for "Skip," `RotateCcw` for "End
 * session"/"New session") so the real, visible state always shows the
 * correct icon; when inert, nothing is visible anyway, so a fixed
 * fallback icon only needs to occupy the identical bounding box — every
 * Lucide icon at this same `h-4 w-4` size does, regardless of which one.
 */
function SecondarySlot({
  action,
  labelCandidates,
  size,
}: {
  action: Action | null;
  labelCandidates: readonly string[];
  size: string;
}) {
  const inert = action === null;
  const Icon = action?.Icon ?? SkipForward;
  return (
    <Button
      variant="ghost"
      onClick={action?.onClick}
      aria-hidden={inert ? "true" : undefined}
      tabIndex={inert ? -1 : undefined}
      className={`shrink-0 rounded-full hover:bg-background active:scale-95 ${size} ${inert ? "invisible pointer-events-none" : ""}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {/* Below `sm:`, the label is `sr-only` — visually hidden, still in
          the accessibility tree — so the icon-only mobile button keeps the
          exact same accessible name a sighted desktop user reads from the
          visible text, with no separate aria-label needed. `not-sr-only`
          (a standard Tailwind utility, no new dependency) restores the
          normal visible label at `sm:` and up, unchanged from before. */}
      <span className="sr-only sm:not-sr-only">
        <StackedLabel candidates={labelCandidates} active={action?.label ?? null} />
      </span>
    </Button>
  );
}

// Same adaptive-capsule principle as CountdownControls: only the controls
// that are actually usable right now are shown, and the bordered "capsule"
// chrome only appears once there's more than one button to group. Five
// states here instead of Countdown's four — awaiting-start is new, and its
// primary label names the *upcoming* phase explicitly ("Start Break"),
// never implying it's already running; the paired Skip stays plain since
// there's only one skip target on screen to disambiguate.
//
// **Layout-stability fix, round 2.** Round 1 ported CountdownControls'
// fix directly (fixed `w-*` widths, stacked labels, both secondary slots
// always rendered, unconditional border width/height) and passed
// automated validation, but round-2 human testing in the real production
// build found the vertical shift was still present. Two corrections here:
//
// 1. **The left secondary slot was always rendered, even for "completed"
//    and "configuring," which never have a left secondary at all** — an
//    unnecessary empty slot paid for by every status, not just the ones
//    that need it. It's now scoped to exactly `showLeftSlot`
//    (running/paused/awaiting-start) — the only three statuses where
//    *some* status in that same group needs it ("paused"), so the other
//    two reserve it only to stay width-matched against "paused," not
//    speculatively everywhere. "completed"/"configuring" render no left
//    slot at all, exactly like the original code — zero extra width cost
//    where it was never needed.
// 2. **The fixed widths from round 1 were wider than necessary and risked
//    mobile overflow** — three fixed-width buttons side by side
//    (left+primary+right, all now always occupying their full width
//    whenever `showLeftSlot` is true) is real horizontal content, and
//    round 1's widths were sized generously without weighing that against
//    a narrow viewport. Widths below are now responsive — a tighter base
//    (mobile) size and a more generous one from `sm:` up — narrowed as
//    far as seemed safe for the actual text ("Start Long Break" is still
//    the long pole; see the implementation report for why this still
//    needs a human mobile check, not just a narrower number).
//
// Every button width is still a fixed `w-*`, not `min-w-*` (the original
// round-1 diagnosis of the primary cause remains correct and unchanged);
// every possible label is still stacked in the same grid cell
// (`StackedLabel`) so width never depends on which one is active; the
// wrapper's border width is still unconditional (colour-only toggle) with
// an explicit, `box-sizing: border-box`-guaranteed height — see
// CountdownControls for the full box-model reasoning behind that part.
//
// The second, independent contributor round 1 flagged but didn't fix —
// `PomodoroApp`'s conditional "Break complete"/"Focus complete" message,
// which also changes height on this same transition — is fixed in that
// file in this same round; see its own comment there.
//
// **Mobile alignment fix.** The right secondary slot had the opposite
// problem from the left one above: it was rendered unconditionally even
// when `rightSecondary` is null (`configuring`'s "Start" screen), reserving
// `rightSecondarySize`'s full width as invisible padding with no matching
// reservation on the left. On desktop this was absorbed by surrounding
// whitespace; at mobile widths the resulting ~404px wrapper exceeded a
// 375px viewport (no `overflow-x: hidden` anywhere in this app), so the
// one visible Start button rendered clipped against the left edge instead
// of centered. The right slot is now only rendered when `rightSecondary`
// is non-null — exactly mirroring how the left slot already only renders
// via `showLeftSlot`. `rightSecondary` is never null for
// running/paused/awaiting-start/completed (every other status already
// assigns it a real action), so this changes nothing for any status except
// `configuring`, where the wrapper now collapses to just the Start button,
// centered on every viewport width.
//
// **Mobile overflow fix (running/paused/awaiting-start/completed).** Even
// with the slot-gating fixes above, three fixed-width buttons side by side
// at the *mobile* size tokens still totalled ~504px (running/paused/
// awaiting-start) or ~404px (completed) — well past a 320-390px phone's
// content width (no `overflow-x: hidden` anywhere in this app, so the
// excess rendered as real horizontal overflow/clipping, confirmed by
// manual Chrome testing). Narrowing the fixed widths further (as rounds 1
// and 2 already did once) runs out of road: `PRIMARY_LABELS` includes
// "Start Long Break," which needs real horizontal space no matter how far
// the other two buttons shrink. Rather than force the full 3-button row
// into a width budget it structurally can't fit, the two *secondary*
// slots go icon-only below `sm:` (fixed `w-11`, the 44px accessible
// touch-target minimum, both height tokens are already ≥44px) — their
// labels become `sr-only` rather than disappearing from the accessibility
// tree, so every action stays discoverable by name even though only its
// icon is visible. The primary button keeps its label visible at every
// width (it's the one thing a user most needs to read), but its mobile
// width/padding/text/icon size are trimmed to leave it the most room this
// arrangement can spare. This was computed against a 320px viewport (the
// strictest target) with the rest of this file's existing fixed-width
// philosophy — not reverified against an actual rendered font, so
// "Start Long Break" specifically (the one label this budget is tightest
// for) is flagged as the first thing to check in a real browser; see the
// implementation report for the exact numbers and the fallback if it's
// still too tight. `sm:` and up are completely unchanged — every value
// above that breakpoint is identical to before this round.
//
// **Label alignment fix.** `Button`'s own `justify-center` (in
// `baseClasses`) centres the icon+label *as one combined row*, not the
// label independently — with the icon sitting only on the left, that
// group's own midpoint (and so the label's midpoint) sits
// `(iconWidth + gap) / 2` to the right of the button's true centre. The
// primary button now carries a third, `aria-hidden`, non-interactive
// span after the label, sized identically to the icon
// (`h-4 w-4 sm:h-5 sm:w-5`) — with equal-width elements flanking both
// sides, `justify-center`'s own group-centring now lands the label
// exactly on the button's true centre, at every breakpoint, with no
// change to `Button.tsx` itself. This consumes additional horizontal
// space inside the already-fixed-width button (another icon-width-plus-
// gap's worth) — on mobile specifically, that shrinks the room left for
// "Start Long Break" (the longest `PRIMARY_LABELS` candidate, and the one
// the previous round's mobile-width budget was already tightest for) by
// roughly another 24px; see the implementation report for the exact
// before/after numbers. `SecondarySlot` is deliberately NOT touched by
// this round — it has the identical root cause at `sm:` and up, but is
// out of scope here.
//
// **Label vertical alignment fix.** Separately from the horizontal fix
// above, the label still read as sitting slightly above the button's
// true vertical centre — an *optical*, not geometric, effect: Tailwind's
// default type scale (unmodified in this project) bundles a line-height
// taller than the glyphs themselves, reserving room for descenders
// (g/j/p/q/y). Every `PRIMARY_LABELS` value happens to have none, so the
// lower half of that reserved space sits visually empty beneath the
// glyphs; `align-items: center` still centres the correct (taller) line
// box, which places the visible ink above the box's — and so the
// button's — true middle. The icon and the horizontal-fix spacer are
// both explicitly-sized boxes with no line-height involvement, so
// neither is the cause and neither is affected by this change.
// `leading-none` on the primary button tightens the label's line box
// toward its actual glyph height, pulling the geometric and optical
// centres back together — inherited by the label text only; it has no
// effect on the icon or spacer (line-height doesn't apply to
// non-text/non-replaced boxes), no effect on width, and is scoped to this
// one `<Button>` call, not `Button.tsx` or `StackedLabel` itself, so
// `SecondarySlot` and `CountdownControls` (which share the identical
// icon+label structure) are unaffected.
//
// **Label vertical alignment fix, round 2 (the actual dominant cause).**
// The font-metric theory above was real but minor — `leading-none` alone
// didn't fix the reported offset, because the *much* larger contributor
// was geometric, not optical: at the narrowed mobile width, "Start Long
// Break" didn't fit `StackedLabel`'s available space on one line and was
// silently wrapping (confirmed via DevTools: the label's rendered height
// was 32px, roughly double a single line). Since `invisible` still
// reserves its layout space, that wrapped height inflated the *shared*
// grid cell for every candidate, including short ones like "Pause" —
// which then rendered at the top of a cell far taller than one line,
// reading as "too high" by much more than any font-metric effect could
// explain. The same undersized width also explains the Play icon looking
// pushed toward the left edge: once `whitespace-nowrap` forbids wrapping,
// text that doesn't fit overflows horizontally instead, pushing the
// `justify-center`-ed icon+label+spacer group outside the button's own
// bounds. Both symptoms share the one cause. The fix is two parts, not a
// transform on either symptom: `StackedLabel` now forces
// `whitespace-nowrap` on every candidate (see its own comment), and
// `primarySize`'s mobile width grew from `w-40` back to `w-56` so "Start
// Long Break" actually fits on that one line. With both in place, every
// candidate is deterministically one line tall (restoring the condition
// `leading-none`'s centring math already assumed), and the icon/spacer
// return to their correct symmetric position with no transform needed —
// confirmed by the user's own DevTools measurement after applying
// `nowrap` alone (32px → 16px, correct centring, no `translateY` needed).
// `leading-none` is kept: it's still doing real, smaller-magnitude work
// now that wrapping no longer masks it. `w-56` reopens the *outer*
// 3-slot wrapper's (running/paused/awaiting-start) total mobile width
// past 320-390px viewport budgets again — see the implementation report
// for the exact numbers; that's a separate, already-flagged tension this
// round doesn't attempt to resolve.
export function PomodoroControls({
  status,
  phase,
  size = "default",
  canStart = true,
  onStart,
  onPause,
  onResume,
  onBeginNext,
  onSkip,
  onEnd,
  onRestart,
}: PomodoroControlsProps) {
  // Below `sm:`, both secondary slots are icon-only — fixed at the 44px
  // accessible touch-target minimum (`w-11`) regardless of `size`, since
  // their height tokens (`h-14`/`h-16`) already clear 44px. `sm:` and up
  // are unchanged from before this round.
  const secondarySize = size === "focus" ? "h-16 w-11 px-0 sm:w-36 sm:px-7" : "h-14 w-11 px-0 sm:w-32 sm:px-6";
  const rightSecondarySize = size === "focus" ? "h-16 w-11 px-0 sm:w-56 sm:px-7" : "h-14 w-11 px-0 sm:w-52 sm:px-6";
  // Primary keeps its label visible at every width. Its mobile width was
  // previously narrowed to `w-40` to leave room for the two icon-only
  // secondary slots, but that was too narrow for "Start Long Break" (the
  // widest `PRIMARY_LABELS` candidate) to render on one line at
  // `text-sm` — confirmed via DevTools measurement, it was forced to
  // wrap, which is what caused the vertical-centring bug `StackedLabel`'s
  // `whitespace-nowrap` now prevents. `w-56` restores enough room for
  // that label on one line at this font size (it's the same width this
  // button used before the mobile-overflow rounds narrowed it — chosen
  // then for the same reason: it's what this exact text needs). `sm:` and
  // up are unchanged; padding/text-size stay at their narrowed values —
  // only the width token changes.
  const primarySize =
    size === "focus"
      ? "h-24 w-56 px-3 text-sm sm:w-72 sm:px-12 sm:text-lg"
      : "h-20 w-56 px-3 text-sm sm:w-64 sm:px-10 sm:text-base";

  let primary: Action;
  let leftSecondary: Action | null = null;
  let rightSecondary: Action | null = null;
  let hasSecondaryChrome = false;
  // Scoped to exactly the three statuses where the left slot matters for
  // width-matching against "paused" (its only genuinely active case) —
  // "completed"/"configuring" never render it, same as the original code.
  let showLeftSlot = false;
  // Only the "Start" case (the final `else` below) can ever be disabled —
  // every other status's primary action is always available once reached.
  let isPrimaryDisabled = false;

  if (status === "running") {
    primary = { label: "Pause", Icon: Pause, onClick: onPause };
    rightSecondary = { label: "Skip", Icon: SkipForward, onClick: onSkip };
    showLeftSlot = true;
    hasSecondaryChrome = true;
  } else if (status === "paused") {
    primary = { label: "Resume", Icon: Play, onClick: onResume };
    leftSecondary = { label: "Skip", Icon: SkipForward, onClick: onSkip };
    rightSecondary = { label: "End session", Icon: RotateCcw, onClick: onEnd };
    showLeftSlot = true;
    hasSecondaryChrome = true;
  } else if (status === "awaiting-start") {
    const phaseWord = PHASE_WORD[phase];
    primary = { label: `Start ${phaseWord}`, Icon: Play, onClick: onBeginNext };
    rightSecondary = { label: "Skip", Icon: SkipForward, onClick: onSkip };
    showLeftSlot = true;
    hasSecondaryChrome = true;
  } else if (status === "completed") {
    primary = { label: "Restart", Icon: RefreshCw, onClick: onRestart };
    rightSecondary = { label: "New session", Icon: RotateCcw, onClick: onEnd };
    hasSecondaryChrome = true;
  } else {
    primary = { label: "Start", Icon: Play, onClick: onStart };
    isPrimaryDisabled = !canStart;
  }

  // Padding, border *width*, and the wrapper's own height are all
  // unconditional — only the border's *colour* and the background/shadow
  // stay conditional on `hasSecondaryChrome`, preserving the original
  // "no visibly empty capsule" design exactly while keeping the box's own
  // dimensions identical across every status. See CountdownControls for
  // the full box-model reasoning (border width otherwise silently adds
  // to an auto-computed height/position whenever it toggles on and off).
  const wrapperHeight = size === "focus" ? "h-28" : "h-24";
  const wrapperChrome = hasSecondaryChrome ? "border-border bg-surface shadow-sm" : "border-transparent";

  // Computed once, reused by both the row and stacked arrangements below
  // — every status's action/label/icon/disabled logic above is completely
  // unaffected by which arrangement is currently visible.
  const primaryButton = (
    <Button
      onClick={primary.onClick}
      disabled={isPrimaryDisabled}
      className={`shrink-0 rounded-full leading-none active:scale-95 ${primarySize}`}
    >
      <primary.Icon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
      <StackedLabel candidates={PRIMARY_LABELS} active={primary.label} />
      {/* Non-interactive, matches the icon's own responsive size exactly
          — see the "Label alignment fix" comment above for why this is
          what actually centres the label (not the icon+label group). */}
      <span className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
    </Button>
  );
  // Only the real actions — never an inert placeholder. Unlike the row
  // below (where an invisible placeholder keeps running/paused/
  // awaiting-start width-matched against each other, preventing a shift
  // during the Skip cycle), this row is independently centred under the
  // primary button with nothing positioned beneath it — a width
  // difference between e.g. running's one button and paused's two only
  // changes this self-contained row's own horizontal extent, never
  // anything else's position, so there's no stability reason to reserve
  // space for an action that doesn't exist on this status.
  const mobileSecondaryActions = [leftSecondary, rightSecondary].filter(
    (action): action is Action => action !== null,
  );

  // **Responsive arrangement fix.** Below `sm:` (640px), the row at the
  // bottom of this function — left icon (44px) + primary (`w-56`, 224px)
  // + right icon (44px) + gaps + padding — totals ~328px, which doesn't
  // reliably fit even a 375px viewport's ~327px available content width
  // (after the page's `px-6`): the margin is about 1px, too thin to trust
  // across real font/border rendering. 320px and 329px overflow it by
  // ~56px/~47px outright. Two more rounds of narrowing the fixed widths
  // already proved there's no room left to find that way — "Start Long
  // Break" needs the room `primarySize` already gives it, and the two
  // icon buttons are already at the 44px accessible minimum. Rather than
  // hunt for a bespoke intermediate breakpoint, this reuses `sm:` — the
  // same breakpoint every size token in this file already switches on —
  // for the arrangement itself: below `sm:`, the primary button stacks
  // above a second row; at `sm:` and up, today's single horizontal row
  // returns unchanged, using the exact same desktop size tokens as
  // before.
  //
  // **Mobile refinement.** The first version of the stacked row reused
  // `SecondarySlot` at its icon-only mobile size — correct for the *row*
  // layout (where it shares width with the wide primary button) but
  // unnecessary here, where the second row has the full viewport to
  // itself: nothing is competing with it for width, so there's no reason
  // to hide the label. It also always rendered an invisible placeholder
  // on whichever side had no real action (running/awaiting-start), which
  // pushed the one real, visible Skip button off-centre in its own row —
  // confirmed via human review as a likely contributor to the stacked
  // layout reading as unbalanced. And the whole stacked block shared one
  // bordered capsule with the primary button, producing one oddly tall,
  // irregularly-shaped container rather than two clearly-sized elements.
  // All three are addressed together: no shared border/background for
  // the mobile block (the primary button's own solid fill already reads
  // as "the main action" without one); only real actions render in the
  // second row, each a plain ghost button with its own visible icon+text
  // (no `StackedLabel`/`SecondarySlot` — that machinery exists to keep a
  // button's width *constant* regardless of which label is active, which
  // matters when a width change would push something positioned below
  // it; nothing sits below this row, so that guarantee isn't needed
  // here, and reusing it would only bring back the icon-only treatment
  // this refinement is removing).
  //
  // Two separate DOM blocks, not a CSS `order`/`flex-direction` toggle on
  // one shared block: tab order follows DOM order, not CSS order, and the
  // stacked arrangement's correct order (primary, then the secondary
  // actions) is the *opposite* of the row's (left secondary, primary,
  // right secondary) — only one block is ever visible at a given width,
  // and `hidden` (`display: none`) removes the other from the
  // accessibility tree and tab order entirely, so there's never a
  // duplicate or mismatched focus stop.
  return (
    <div className="mt-8">
      <div className="flex sm:hidden flex-col items-center gap-3">
        {primaryButton}
        {mobileSecondaryActions.length > 0 && (
          <div className="flex items-center justify-center gap-1">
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

      <div
        className={`hidden sm:inline-flex sm:items-center gap-1 rounded-full border p-2 ${wrapperHeight} ${wrapperChrome}`}
      >
        {showLeftSlot && (
          <SecondarySlot action={leftSecondary} labelCandidates={LEFT_SECONDARY_LABELS} size={secondarySize} />
        )}
        {primaryButton}
        {rightSecondary && (
          <SecondarySlot action={rightSecondary} labelCandidates={RIGHT_SECONDARY_LABELS} size={rightSecondarySize} />
        )}
      </div>
    </div>
  );
}
