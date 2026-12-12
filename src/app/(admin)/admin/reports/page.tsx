// File: src/app/(admin)/admin/reports/page.tsx
// (REPLACE the whole file)

import { FileDown } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getCarrierDrivers, getCarriers } from "@/lib/data";
import { readExportFilters } from "@/lib/export-filters";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/admin/filter-bar";

export const metadata = { title: "Reports" };

const SELECT =
  "h-11 w-full rounded-lg border bg-white px-3 text-[15px] font-medium";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireRole("admin");
  const sp = await searchParams;
  const f = readExportFilters(sp);
  const [carriers, drivers] = await Promise.all([
    getCarriers(),
    getCarrierDrivers({ includeInactive: true }),
  ]);
  const carrierName = new Map(carriers.map((c) => [c.id, c.companyName]));
  const driverOptions = drivers
    .filter((d) => !f.carrierId || d.carrierId === f.carrierId)
    .sort(
      (a, b) =>
        (carrierName.get(a.carrierId) ?? "").localeCompare(
          carrierName.get(b.carrierId) ?? "",
        ) || a.name.localeCompare(b.name),
    );

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Download damages and reviews as CSV (opens in Excel or Google Sheets)."
      />
      <FilterBar showVerified={false} />
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">
        Showing {f.label} · by job date
      </p>

      {/* Plain GET form: each button downloads its own file with these filters */}
      <form
        method="get"
        className="max-w-3xl space-y-5 rounded-2xl border bg-card p-5"
      >
        {(["period", "from", "to"] as const).map(
          (k) =>
            sp[k] && <input key={k} type="hidden" name={k} value={sp[k]} />,
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-sm font-semibold">Carrier</span>
            <select
              name="carrier"
              defaultValue={f.carrierId ?? ""}
              className={SELECT}
            >
              <option value="">All</option>
              {carriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-semibold">Carrier driver</span>
            <select
              name="carrierDriver"
              defaultValue={f.carrierDriver ?? ""}
              className={SELECT}
            >
              <option value="">All</option>
              <option value="unassigned">Unassigned (driver blank)</option>
              {driverOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {f.carrierId ? "" : `${carrierName.get(d.carrierId)} · `}
                  {d.name}
                  {!d.active ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-semibold">Wrapping corrected</span>
            <select
              name="wrapping"
              defaultValue={f.wrapping ?? ""}
              className={SELECT}
            >
              <option value="">All jobs</option>
              <option value="yes">Jobs with a correction</option>
              <option value="no">Jobs without one</option>
            </select>
          </label>
        </div>
        <p className="text-sm text-muted-foreground">
          Pick a carrier and press &quot;Apply&quot; to narrow the driver list.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="submit"
            formAction="/admin/reports"
            className="h-11 rounded-lg border bg-white px-5 text-sm font-semibold hover:border-foreground/30"
          >
            Apply
          </button>
          <button
            type="submit"
            formAction="/admin/reports/damages"
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-secondary px-5 text-sm font-semibold text-white"
          >
            <FileDown className="h-4 w-4" /> Damages CSV
          </button>
          <button
            type="submit"
            formAction="/admin/reports/reviews"
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white"
          >
            <FileDown className="h-4 w-4" /> Reviews CSV
          </button>
        </div>
      </form>
    </div>
  );
}
