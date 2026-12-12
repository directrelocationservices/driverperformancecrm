// File: src/lib/export-filters.ts
// (NEW file)

import { resolveFilters } from "@/lib/periods";
import type { ExportFilters } from "@/lib/data/exports";

const isUuid = (v?: string | null) => !!v && /^[0-9a-f-]{36}$/i.test(v);

/** Reports page / export links: ?period=&from=&to=&carrier=&carrierDriver=&wrapping= */
export function readExportFilters(
  sp: Record<string, string | undefined>,
): ExportFilters & { label: string } {
  const { range, label } = resolveFilters(sp);
  return {
    range,
    label,
    carrierId: isUuid(sp.carrier) ? sp.carrier : undefined,
    carrierDriver:
      sp.carrierDriver === "unassigned" || isUuid(sp.carrierDriver)
        ? sp.carrierDriver
        : undefined,
    wrapping:
      sp.wrapping === "yes" || sp.wrapping === "no" ? sp.wrapping : undefined,
  };
}

export function exportFileName(kind: string, f: ExportFilters) {
  const period = f.range
    ? `${f.range.from ?? "start"}_to_${f.range.to ?? "today"}`
    : "all-time";
  return `drs-${kind}-${period}.csv`;
}
