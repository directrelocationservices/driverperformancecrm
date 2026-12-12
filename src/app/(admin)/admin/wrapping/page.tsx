// File: src/app/(admin)/admin/wrapping/page.tsx
// (NEW file)

import Link from "next/link";
import { PackageX, Plus, Truck, Users } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getUsers,
  getWrappingIssues,
  getWrappingReports,
  summarizeWrapping,
} from "@/lib/data";
import { resolveFilters, type FilterParams } from "@/lib/periods";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { FilterBar } from "@/components/admin/filter-bar";
import {
  WrappingCard,
  wrappingIssueLabel,
} from "@/components/wrapping/wrapping-card";

export const metadata = { title: "Improper wrapping" };

const SHOW = 50;

export default async function WrappingDashboard({
  searchParams,
}: {
  searchParams: Promise<FilterParams>;
}) {
  await requireRole("admin");
  const { range, label } = resolveFilters(await searchParams);
  const [reports, users, issues] = await Promise.all([
    getWrappingReports({ range, limit: 2000 }),
    getUsers(),
    getWrappingIssues(),
  ]);
  const names = Object.fromEntries(users.map((u) => [u.id, u.name]));
  const { byDriver, byIssue } = summarizeWrapping(reports);
  const maxIssue = byIssue[0]?.count ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Improper wrapping"
        description="Items found badly wrapped. Each report counts against the lead driver of the job."
        actions={
          <Link
            href="/admin/wrapping/new"
            className="flex h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Add report
          </Link>
        }
      />

      <div>
        <FilterBar showVerified={false} />
        <p className="mt-2 text-sm text-muted-foreground">
          Showing {label} · by date found
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Reports"
          value={reports.length}
          icon={PackageX}
          tone="primary"
        />
        <StatCard
          label="Drivers with reports"
          value={byDriver.length}
          icon={Users}
        />
        <StatCard
          label="Most common problem"
          value={byIssue[0] ? wrappingIssueLabel(byIssue[0].key, issues) : "—"}
          icon={Truck}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Per driver */}
        <section className="rounded-2xl border bg-card">
          <h2 className="border-b px-4 py-3.5 text-lg font-bold sm:px-5">
            By driver
          </h2>
          {byDriver.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No reports in this period.
            </p>
          ) : (
            <ul className="divide-y">
              {byDriver.map((d) => (
                <li key={d.driverId} className="px-4 py-3 sm:px-5">
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/admin/drivers/${d.driverId}#wrapping`}
                      className="font-semibold hover:text-primary"
                    >
                      {names[d.driverId] ?? "Driver"}
                    </Link>
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-sm font-bold text-red-700">
                      {d.total}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {Object.entries(d.issues)
                      .sort((a, b) => b[1] - a[1])
                      .map(
                        ([k, n]) => `${wrappingIssueLabel(k, issues)} (${n})`,
                      )
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Per issue */}
        <section className="rounded-2xl border bg-card">
          <h2 className="border-b px-4 py-3.5 text-lg font-bold sm:px-5">
            By problem
          </h2>
          {byIssue.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No reports in this period.
            </p>
          ) : (
            <ul className="space-y-3 p-4 sm:p-5">
              {byIssue.map((i) => (
                <li key={i.key}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">
                      {wrappingIssueLabel(i.key, issues)}
                    </span>
                    <span className="font-bold tabular-nums">{i.count}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(i.count / maxIssue) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold sm:text-xl">
          Reports
          {reports.length > SHOW && ` (latest ${SHOW} of ${reports.length})`}
        </h2>
        {reports.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card px-4 py-14 text-center">
            <PackageX className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">No reports in this period</p>
            <p className="text-sm text-muted-foreground">
              Reports from admins and delivery drivers show up here.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {reports.slice(0, SHOW).map((r) => (
              <WrappingCard
                key={r.id}
                report={r}
                issues={issues}
                names={names}
                jobHref={`/admin/jobs/${r.jobId}#wrapping`}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
