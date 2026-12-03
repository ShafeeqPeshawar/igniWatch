import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { countryLabel, NOT_RECORDED_COUNTRY, UNKNOWN_COUNTRY, type ToolSummary, type WindowTotals } from "@/lib/analytics/analytics-model";
import type { CountryLookupStatus } from "@/lib/analytics/country-resolver";
import { loadOwnerAnalytics } from "@/lib/analytics/owner-analytics-data";

export const metadata: Metadata = {
  title: "Analytics",
  robots: { index: false, follow: false },
};

const number = new Intl.NumberFormat("en-US");

function formatDay(dayKey: string): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(
    Date.UTC(year, month - 1, day),
  );
}

const COUNTRY_STATUS: Record<CountryLookupStatus, string> = {
  off: "Country lookup is off, so new visits and actions are counted under “Not recorded”.",
  on: "Country lookup is on. Addresses are looked up locally and never stored; only the country is counted.",
  unavailable: "Country lookup is on, but its database couldn’t be loaded, so new events count as “Unknown”. Check the server log.",
};

function TotalsTable({ caption, rows }: { caption: string; rows: [label: string, totals: WindowTotals][] }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-xs text-foreground-muted">
          <td />
          <th scope="col" className="whitespace-nowrap pb-2 pl-3 text-right font-medium">
            Today
          </th>
          <th scope="col" className="whitespace-nowrap pb-2 pl-3 text-right font-medium">
            7 days
          </th>
          <th scope="col" className="whitespace-nowrap pb-2 pl-3 text-right font-medium">
            30 days
          </th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map(([label, totals]) => (
          <tr key={label} className="border-t border-border">
            <th scope="row" className="py-2 pr-2 text-left font-normal text-foreground-muted">
              {label}
            </th>
            <td className="py-2 pl-3 text-right font-medium text-foreground">{number.format(totals.today)}</td>
            <td className="py-2 pl-3 text-right font-medium text-foreground">{number.format(totals.last7Days)}</td>
            <td className="py-2 pl-3 text-right font-medium text-foreground">{number.format(totals.last30Days)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CountryTable({ tool }: { tool: ToolSummary }) {
  const recorded = tool.countries.filter((row) => row.country !== NOT_RECORDED_COUNTRY && row.country !== UNKNOWN_COUNTRY).length;
  const cell = "px-3 py-2 text-right";
  return (
    <details className="group rounded-lg border border-border bg-surface" data-country-tool={tool.tool}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-foreground marker:hidden">
        <span>{tool.label}</span>
        <span className="text-xs font-normal text-foreground-muted">
          {recorded === 1 ? "1 country" : `${recorded} countries`} · {number.format(tool.visits.last30Days)} {tool.visits.last30Days === 1 ? "visit" : "visits"} ·{" "}
          {number.format(tool.actions.last30Days)} {tool.actionLabel.toLowerCase()}
        </span>
      </summary>
      {tool.countries.length === 0 ? (
        <p className="border-t border-border px-4 py-3 text-sm text-foreground-muted">No visits or actions in the last 30 days.</p>
      ) : (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">
              {tool.label} by country: page visits and {tool.actionLabel.toLowerCase()}, today, 7 days and 30 days
            </caption>
            <thead>
              <tr className="text-xs text-foreground-muted">
                <th scope="col" rowSpan={2} className="px-4 py-2 text-left align-bottom font-medium">
                  Country
                </th>
                <th scope="colgroup" colSpan={3} className="px-3 pt-2 text-center font-medium">
                  Page visits
                </th>
                <th scope="colgroup" colSpan={3} className="px-3 pt-2 text-center font-medium">
                  {tool.actionLabel}
                </th>
              </tr>
              <tr className="text-xs text-foreground-muted">
                {["Today", "7 days", "30 days", "Today", "7 days", "30 days"].map((label, index) => (
                  <th key={index} scope="col" className="whitespace-nowrap px-3 pb-2 text-right font-normal">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {tool.countries.map((row) => (
                <tr key={row.country} className="border-t border-border" data-country={row.country}>
                  <th scope="row" className="px-4 py-2 text-left font-normal text-foreground">
                    {countryLabel(row.country)}
                    {row.country.length === 2 && <span className="ml-1.5 text-xs text-foreground-muted">{row.country}</span>}
                  </th>
                  <td className={cell}>{number.format(row.visits.today)}</td>
                  <td className={cell}>{number.format(row.visits.last7Days)}</td>
                  <td className={cell}>{number.format(row.visits.last30Days)}</td>
                  <td className={cell}>{number.format(row.actions.today)}</td>
                  <td className={cell}>{number.format(row.actions.last7Days)}</td>
                  <td className={cell}>{number.format(row.actions.last30Days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

/**
 * The owner-only analytics dashboard. Rendered on the server per request.
 * The session check happens before any counts are read, so a signed-out
 * request gets a redirect and never any data.
 */
export default async function OwnerAnalyticsPage() {
  const data = await loadOwnerAnalytics();
  if (!data) redirect("/owner/login");

  const { summary, countryLookup, generatedAt } = data;
  const updated = new Intl.DateTimeFormat("en-GB", { timeZone: summary.timeZone, hour: "2-digit", minute: "2-digit" }).format(generatedAt);
  const secondaryButton =
    "inline-flex h-10 items-center rounded-md border border-border px-3 text-sm font-medium text-foreground-muted transition-colors hover:border-accent/40 hover:text-foreground";

  return (
    <Container>
      <div className="flex flex-col gap-10 py-12 sm:py-16">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-accent">Owner</p>
            <h1 className="mt-1 text-2xl font-semibold text-foreground">Analytics</h1>
            <p className="mt-2 max-w-2xl text-sm text-foreground-muted">
              Page visits and each tool&apos;s main action, counted separately. Aggregate counts only: no IP addresses, visitor IDs or
              event logs. Days run on {summary.timeZone} time; 7 and 30 days include today. Updated {updated}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/owner/analytics" className={secondaryButton}>
              Refresh
            </Link>
            <form method="post" action="/api/owner/logout">
              <button type="submit" className={secondaryButton}>
                Sign out
              </button>
            </form>
          </div>
        </div>

        <section aria-labelledby="totals-heading" className="flex flex-col gap-4">
          <h2 id="totals-heading" className="text-lg font-semibold text-foreground">
            Visits and actions
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h3 className="mb-3 text-base font-semibold text-accent">All seven tools</h3>
              <TotalsTable
                caption="All seven tools"
                rows={[
                  ["Page visits", summary.total.visits],
                  ["Tool actions (all kinds)", summary.total.actions],
                ]}
              />
            </Card>
            {summary.tools.map((tool) => (
              <Card key={tool.tool} data-tool={tool.tool}>
                <h3 className="mb-3 text-base font-semibold text-foreground">{tool.label}</h3>
                <TotalsTable
                  caption={tool.label}
                  rows={[
                    ["Page visits", tool.visits],
                    [tool.actionLabel, tool.actions],
                  ]}
                />
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="countries-heading" className="flex flex-col gap-3">
          <div>
            <h2 id="countries-heading" className="text-lg font-semibold text-foreground">
              Countries
            </h2>
            <p className="max-w-2xl text-sm text-foreground-muted" data-country-status={countryLookup}>
              {COUNTRY_STATUS[countryLookup]} “Not recorded” also covers anything counted before countries were tracked; those totals are
              never assigned to a country.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {summary.tools.map((tool) => (
              <CountryTable key={tool.tool} tool={tool} />
            ))}
          </div>
        </section>

        <section aria-labelledby="daily-heading" className="flex flex-col gap-3">
          <div>
            <h2 id="daily-heading" className="text-lg font-semibold text-foreground">
              Last 30 days
            </h2>
            <p className="text-sm text-foreground-muted">Each cell shows page visits / that tool&apos;s action.</p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full min-w-[60rem] text-sm">
              <caption className="sr-only">Daily page visits and tool actions, newest first</caption>
              <thead>
                <tr className="text-xs text-foreground-muted">
                  <th scope="col" className="px-4 py-3 text-left font-medium">
                    Day
                  </th>
                  {summary.tools.map((tool) => (
                    <th key={tool.tool} scope="col" className="px-3 py-3 text-right font-medium">
                      {tool.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {summary.daily.map((row) => (
                  <tr key={row.day} className="border-t border-border">
                    <th scope="row" className="whitespace-nowrap px-4 py-2 text-left font-normal text-foreground-muted">
                      <time dateTime={row.day}>{row.day === summary.today ? `Today · ${formatDay(row.day)}` : formatDay(row.day)}</time>
                    </th>
                    {summary.tools.map((tool) => (
                      <td key={tool.tool} className="whitespace-nowrap px-3 py-2 text-right text-foreground">
                        {number.format(row.counts[tool.tool].visits)} / {number.format(row.counts[tool.tool].actions)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Container>
  );
}
