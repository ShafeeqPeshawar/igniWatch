/**
 * Phase 7D.2 — the small, framework-independent browser-Notification
 * capability layer. Detection and permission-request only — this module
 * never constructs a `Notification` (that is exclusively Phase 7D.3's
 * concern, runtime emission, which does not exist yet). No React, no DOM
 * event listeners, no persistence: every function here is a plain,
 * synchronous (or Promise-returning) read of *authoritative browser
 * state*, safe to call from anywhere, including during SSR (where it
 * degrades to `"unsupported"`, deterministically, rather than throwing).
 *
 * **`Notification.permission` is never persisted by igniWatch** — the
 * browser is the sole source of truth for it, exactly like every other
 * permission-gated Web API already reflected elsewhere in this codebase
 * (e.g. `resolveLocalTimeZone`'s own "always read fresh, never cached"
 * discipline). Only the per-alarm `notify` *preference* is persisted
 * (`ScheduledItemDefinition.notify`, unchanged since Phase 7C1) — this
 * module has no persistence concern at all.
 *
 * Reusable, unmodified, by Phase 7D.3's future runtime notification
 * bridge (which will call `resolveNotificationCapability()` at emission
 * time, never this module's own React-facing hook) and, later, by
 * Reminders — without needing to be rewritten for either.
 */

export type NotificationCapabilityState = "unsupported" | "default" | "granted" | "denied";

function getNotificationConstructor(): typeof Notification | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Notification;
}

/**
 * Reads the current, authoritative browser capability/permission state.
 * Never throws — an unsupported browser (no `Notification` global, or SSR)
 * resolves to `"unsupported"`, never a crash.
 */
export function resolveNotificationCapability(): NotificationCapabilityState {
  const NotificationClass = getNotificationConstructor();
  if (!NotificationClass) return "unsupported";
  try {
    const permission = NotificationClass.permission;
    if (permission === "granted") return "granted";
    if (permission === "denied") return "denied";
    return "default";
  } catch {
    return "unsupported";
  }
}

/**
 * Requests permission — the caller is responsible for only invoking this
 * from a genuine, explicit user gesture (see `use-notification-capability.ts`
 * and `AlarmFormDialog`'s own notify-toggle handler); this function itself
 * has no gesture-detection of any kind, by design (matching how
 * `alarm-audio-bridge.ts`'s own `primeAlarmAudio` similarly trusts its
 * caller). Defensively wrapped: a rejected/throwing `requestPermission()`
 * call (or a browser that removed the API between the capability check and
 * the request) resolves to the current actual capability rather than
 * throwing, so a caller's UI never crashes and never needs its own
 * try/catch.
 */
export async function requestNotificationPermission(): Promise<NotificationCapabilityState> {
  const NotificationClass = getNotificationConstructor();
  if (!NotificationClass) return "unsupported";
  try {
    const result = await NotificationClass.requestPermission();
    if (result === "granted") return "granted";
    if (result === "denied") return "denied";
    return "default";
  } catch {
    return resolveNotificationCapability();
  }
}

let pendingPermissionRequest: Promise<NotificationCapabilityState> | null = null;

/**
 * The same request as `requestNotificationPermission`, but de-duplicated:
 * while one request is already in flight, a concurrent caller receives the
 * *same* pending promise instead of triggering a second
 * `Notification.requestPermission()` call. This is what
 * `useNotificationCapability`'s click handler calls, so a rapid double-
 * click/toggle on the notify switch can never fire two concurrent
 * permission prompts — directly testable here, independent of React,
 * unlike the hook's own `isRequesting` state (which exists separately,
 * only for the UI's busy/disabled presentation).
 */
export function requestNotificationPermissionOnce(): Promise<NotificationCapabilityState> {
  if (pendingPermissionRequest) return pendingPermissionRequest;
  const request = requestNotificationPermission().finally(() => {
    pendingPermissionRequest = null;
  });
  pendingPermissionRequest = request;
  return request;
}

/**
 * What a boolean notify-preference toggle should *do*, given the desired
 * next value and the current capability — deliberately generic (not
 * Alarm-specific), so a future Reminder form's identical toggle can reuse
 * it unchanged. Pure and synchronous: it only decides *intent*, never
 * performs the actual permission request or preference write itself —
 * the caller (`AlarmFormDialog`'s notify handler) executes it.
 *
 * - Turning OFF (`next === false`) never needs permission, so it's always
 *   `"set-false"`, regardless of capability.
 * - Turning ON while already `"granted"` needs no new prompt: `"set-true"`.
 * - Turning ON while `"default"` must request permission from the calling
 *   gesture: `"request-permission"` — the preference itself is only ever
 *   set `true` by the *caller*, and only if that request actually
 *   resolves `"granted"` (never by this function, which never sees the
 *   request's outcome).
 * - Turning ON while `"denied"`/`"unsupported"` can never succeed:
 *   `"no-op"` — no request, no preference change.
 *
 * By construction, the preference can only ever become `true` via
 * `"set-true"` (already-granted) or a caller-side `"granted"` result from
 * `"request-permission"` — never any other path — which is what
 * structurally guarantees a notify preference can't become `true` without
 * genuinely granted permission.
 */
export type NotifyToggleIntent = "set-true" | "set-false" | "request-permission" | "no-op";

export function resolveNotifyToggleIntent(next: boolean, capability: NotificationCapabilityState): NotifyToggleIntent {
  if (!next) return "set-false";
  if (capability === "granted") return "set-true";
  if (capability === "default") return "request-permission";
  return "no-op";
}
