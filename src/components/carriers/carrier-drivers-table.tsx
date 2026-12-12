// File: src/components/carriers/carrier-drivers-table.tsx
// (NEW file)

import { AlertTriangle, Users } from "lucide-react";
import { formatCurrency, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Pill } from "@/components/shared/pill";
import { CarrierDriverDialogButton } from "@/components/carriers/carrier-driver-dialog";
import type { CarrierDriver, CarrierDriverStats } from "@/types";

const COLS: [string, (r: CarrierDriverStats) => string][] = [
  ["Jobs", (r) => String(r.jobs)],
  [
    "Damages",
    (r) => (r.damages ? `${r.damages} · ${formatCurrency(r.damageCost)}` : "0"),
  ],
  ["Negative reviews", (r) => String(r.negativeReviews)],
  ["Positive reviews", (r) => String(r.positiveReviews)],
  [
    "On-time",
    (r) => (r.onTimeRate === null ? "—" : formatPercent(r.onTimeRate)),
  ],
  ["Wrapping corrected", (r) => String(r.wrappingCorrections)],
];

const hasRecords = (r: CarrierDriverStats) =>
  r.jobs + r.damages + r.negativeReviews + r.positiveReviews > 0;

/**
 * Drivers tab: the carrier's roster with each driver's numbers, best score first.
 * Admins can edit; a carrier login sees it read-only (no roster prop).
 */
export function CarrierDriversTable({
  rows,
  unassigned,
  roster,
  carrierId,
}: {
  rows: CarrierDriverStats[];
  unassigned: CarrierDriverStats;
  /** Admin only: the roster, for the edit buttons */
  roster?: CarrierDriver[];
  carrierId?: string;
}) {
  const byId = new Map((roster ?? []).map((d) => [d.id, d]));
  const canEdit = !!roster && !!carrierId;

  return (
    <div className="space-y-4">
      {hasRecords(unassigned) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              Unassigned: carrier known, driver blank
            </p>
            <p className="mt-0.5">
              {unassigned.jobs} job{unassigned.jobs === 1 ? "" : "s"} ·{" "}
              {unassigned.damages} damage
              {unassigned.damages === 1 ? "" : "s"}
              {unassigned.damages
                ? ` (${formatCurrency(unassigned.damageCost)})`
                : ""}{" "}
              · {unassigned.negativeReviews + unassigned.positiveReviews} rated
              review
              {unassigned.negativeReviews + unassigned.positiveReviews === 1
                ? ""
                : "s"}{" "}
              not yet attributed to a driver.
              {canEdit &&
                " Set the carrier driver on the job page to attribute them."}
            </p>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card px-4 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">No drivers on the roster yet</p>
          {canEdit && (
            <p className="text-sm text-muted-foreground">
              Add this carrier&apos;s drivers to track each one.
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Mobile */}
          <div className="space-y-3 md:hidden">
            {rows.map((r, i) => (
              <div
                key={r.driverId}
                className={cn(
                  "rounded-xl border bg-card p-4",
                  !r.active && "opacity-60",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {i + 1}. {r.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.unitNumber ? `Unit ${r.unitNumber}` : "No unit"}
                      {!r.active && " · Inactive"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-sm font-bold text-white">
                      {r.score}
                    </span>
                    {canEdit && byId.get(r.driverId!) && (
                      <CarrierDriverDialogButton
                        carrierId={carrierId!}
                        driver={byId.get(r.driverId!)}
                      />
                    )}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {COLS.map(([label, f]) => (
                    <div
                      key={label}
                      className="rounded-lg bg-muted/50 px-1 py-2"
                    >
                      <p className="text-[10px] font-medium text-muted-foreground">
                        {label}
                      </p>
                      <p className="truncate text-xs font-bold">{f(r)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Driver</th>
                  {COLS.map(([label]) => (
                    <th
                      key={label}
                      className="whitespace-nowrap px-3 py-3 text-right"
                    >
                      {label}
                    </th>
                  ))}
                  <th className="whitespace-nowrap px-3 py-3 text-right">
                    Score
                  </th>
                  {canEdit && <th className="w-12" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr
                    key={r.driverId}
                    className={cn(
                      "hover:bg-muted/40",
                      !r.active && "opacity-60",
                    )}
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold">{r.name}</p>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {r.unitNumber ? `Unit ${r.unitNumber}` : "No unit"}
                        {!r.active && <Pill>Inactive</Pill>}
                      </p>
                    </td>
                    {COLS.map(([label, f]) => (
                      <td
                        key={label}
                        className="whitespace-nowrap px-3 py-3 text-right"
                      >
                        {f(r)}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <span className="rounded-full bg-secondary px-2.5 py-1 font-bold text-white">
                        {r.score}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="px-2 py-2">
                        {byId.get(r.driverId!) && (
                          <CarrierDriverDialogButton
                            carrierId={carrierId!}
                            driver={byId.get(r.driverId!)}
                          />
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
