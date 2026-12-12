// File: src/components/carriers/carrier-driver-picker.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Truck } from "lucide-react";
import { toast } from "sonner";
import { setRecordCarrierDriverAction } from "@/app/(admin)/admin/carrier-driver-actions";
import type { CarrierDriver } from "@/types";
import type { CarrierDriverRecord } from "@/lib/data/carrier-drivers";

/**
 * Admin: the carrier driver on a job, damage, review or claim.
 * The list is the carrier's active roster (plus the current pick if inactive).
 */
export function CarrierDriverPicker({
  kind,
  id,
  value,
  drivers,
  fallbackName,
  label = "Carrier driver",
}: {
  kind: CarrierDriverRecord;
  id: string;
  value: string | null | undefined;
  /** This carrier's roster */
  drivers: CarrierDriver[];
  /** Shown for "blank": the job's carrier driver it falls back to */
  fallbackName?: string;
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useState(value ?? "");
  const options = drivers.filter((d) => d.active || d.id === value);

  const save = (next: string) => {
    const prev = current;
    setCurrent(next);
    startTransition(async () => {
      const res = await setRecordCarrierDriverAction(kind, id, next || null);
      if (res.error) {
        setCurrent(prev);
        toast.error(res.error);
      } else {
        toast.success("Carrier driver saved");
        router.refresh();
      }
    });
  };

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="flex items-center gap-1.5 font-semibold">
        <Truck className="h-4 w-4 text-muted-foreground" /> {label}
      </span>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => save(e.target.value)}
        className="h-9 min-w-0 max-w-full rounded-lg border bg-white px-2.5 text-sm font-medium"
      >
        <option value="">
          {fallbackName
            ? `Same as job (${fallbackName})`
            : drivers.length
              ? "Not known"
              : "No drivers on this carrier's roster"}
        </option>
        {options.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
            {d.unitNumber ? ` · ${d.unitNumber}` : ""}
            {!d.active ? " (inactive)" : ""}
          </option>
        ))}
      </select>
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : current ? (
        <Check className="h-4 w-4 text-green-600" />
      ) : null}
    </label>
  );
}
