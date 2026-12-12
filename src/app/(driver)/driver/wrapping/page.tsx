// File: src/app/(driver)/driver/wrapping/page.tsx
// (NEW file)

import Link from "next/link";
import { CheckCircle2, PackageX, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getUsers, getWrappingIssues, getWrappingReports } from "@/lib/data";
import { PageHeader } from "@/components/shared/page-header";
import { WrappingCard } from "@/components/wrapping/wrapping-card";

export const metadata = { title: "Wrapping reports" };

export default async function DriverWrappingPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await requireRole("driver");
  const saved = (await searchParams).saved === "1";
  const [mine, against, issues, users] = await Promise.all([
    getWrappingReports({ reportedBy: user.id, limit: 50 }),
    getWrappingReports({ driverId: user.id, limit: 50 }),
    getWrappingIssues(),
    getUsers(),
  ]);
  const names = Object.fromEntries(users.map((u) => [u.id, u.name]));

  const list = (rows: typeof mine, empty: string) =>
    rows.length === 0 ? (
      <p className="rounded-2xl border border-dashed bg-card px-4 py-8 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    ) : (
      <div className="grid gap-3">
        {rows.map((r) => (
          <WrappingCard key={r.id} report={r} issues={issues} names={names} />
        ))}
      </div>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Improper wrapping"
        description="Report items that weren't wrapped properly."
        actions={
          <Link
            href="/driver/wrapping/new"
            className="flex h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Report wrapping
          </Link>
        }
      />
      {saved && (
        <p className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
          <CheckCircle2 className="h-4 w-4" /> Report saved. Thank you.
        </p>
      )}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold sm:text-xl">
          <PackageX className="h-5 w-5 text-primary" /> Counted against you
        </h2>
        {list(against, "No wrapping reports on your loads.")}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold sm:text-xl">Reports you made</h2>
        {list(mine, "You haven't reported any wrapping yet.")}
      </section>
    </div>
  );
}
