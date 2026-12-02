import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { getOwnerAuthConfig, isOwnerSignedIn } from "@/lib/owner-auth/owner-access";

export const metadata: Metadata = {
  title: "Owner sign-in",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  invalid: "That password didn't work. Try again.",
  rate: "Too many sign-in attempts. Wait a few minutes, then try again.",
  unavailable: "Owner access isn't set up on this server.",
};

/**
 * Owner sign-in. A plain HTML form posting to /api/owner/login, so it
 * works with no client JavaScript. Already signed in → straight to the
 * dashboard.
 */
export default async function OwnerLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await isOwnerSignedIn()) redirect("/owner/analytics");
  const params = await searchParams;
  const configured = getOwnerAuthConfig() !== null;
  const errorKey = typeof params.error === "string" ? params.error : "";
  const message = !configured ? ERRORS.unavailable : ERRORS[errorKey];
  const signedOut = params["signed-out"] === "1";

  return (
    <Container>
      <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col justify-center gap-6 py-16">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-accent">Owner</p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground">Sign in to analytics</h1>
        </div>

        {signedOut && !message && (
          <p role="status" className="text-sm text-foreground-muted">
            You&apos;re signed out.
          </p>
        )}
        {message && (
          <p role="alert" className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground">
            {message}
          </p>
        )}

        <form method="post" action="/api/owner/login" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="owner-password" className="text-sm font-medium text-foreground">
              Password
            </label>
            <input
              id="owner-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              disabled={!configured}
              className="h-11 rounded-md border border-border bg-surface px-3 text-base text-foreground outline-none transition-colors focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            />
          </div>
          <Button type="submit" disabled={!configured}>
            Sign in
          </Button>
        </form>
      </div>
    </Container>
  );
}
