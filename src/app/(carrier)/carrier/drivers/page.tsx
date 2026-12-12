// File: src/app/(carrier)/carrier/drivers/page.tsx
// (NEW file)

import { requireRole } from "@/lib/auth/session";
import {
  getCarrierDriverStats,
  getCarrierDrivers,
  getMyCarrier,
  getWrappingCorrections,
} from "@/lib/data";
import { resolveFilters, type FilterParams } from "@/lib/periods";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { CarrierDriversTable } from "@/components/carriers/carrier-drivers-table";
import { WrappingCorrectionCard } from "@/components/carriers/wrapping-correction-card";

export const metadata = { title: "Drivers" };

/** Carrier login: its own drivers' numbers, read-only */
export default async function CarrierDriversPage({
  searchParams,
}: {
  searchParams: Promise<FilterParams>;
}) {
  await requireRole("carrier");
  const carrier = await getMyCarrier();
  if (!carrier)
    return (
      <PageHeader
        title="Drivers"
        description="Your login isn't linked to a carrier yet."
      />
    );
  const { range, label } = resolveFilters(await searchParams);
  const [stats, roster, corrections] = await Promise.all([
    getCarrierDriverStats(carrier.id, range),
    getCarrierDrivers({ carrierId: carrier.id, includeInactive: true }),
    getWrappingCorrections({ carrierId: carrier.id, range, withPhotos: false }),
  ]);
  const names = new Map(roster.map((d) => [d.id, d.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Drivers"
        description={`${carrier.companyName} · each driver's jobs, damages, reviews, on-time deliveries and wrapping corrections for Direct Relocation Services.`}
      />
      <div>
        <FilterBar showVerified={false} />
        <p className="-mt-3 mb-4 text-sm text-muted-foreground">
          Showing {label} · by job date
        </p>
        <CarrierDriversTable rows={stats.rows} unassigned={stats.unassigned} />
      </div>
      {corrections.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold sm:text-xl">
            Wrapping corrections made
          </h2>
          <div className="grid gap-3">
            {corrections.map((c) => (
              <WrappingCorrectionCard
                key={c.id}
                item={c}
                driverName={names.get(c.carrierDriverId) ?? "Driver"}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
