// File: src/lib/data/carrier-drivers.ts
// (NEW file)

import { createClient } from "@/lib/supabase/server";
import { FLEET_BUCKET } from "@/lib/evidence/paths";
import { getScoring } from "./fleet";
import type {
  CarrierDriver,
  CarrierDriverStats,
  DateRange,
  ScoringSettings,
  WrappingCorrection,
} from "@/types";
import type { Tables } from "@/types/supabase";

type DriverRow = Tables<"carrier_drivers">;
type CorrectionRow = Tables<"wrapping_corrections">;

const SIGNED_URL_SECONDS = 60 * 60;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** Default points (Settings → scoring can change them) */
export const CARRIER_POINTS = {
  carrierDamage: -10,
  carrierNegativeReview: -5,
  carrierPositiveReview: 2,
  carrierLate: -2,
  wrappingCorrected: 3,
} as const;

const toDriver = (r: DriverRow): CarrierDriver => ({
  id: r.id,
  carrierId: r.carrier_id,
  name: r.name,
  phone: r.phone,
  unitNumber: r.unit_number,
  active: r.active,
  notes: r.notes,
});

/* =========================================================
   Roster
   ========================================================= */
/** A carrier's roster, or every carrier's (for dropdowns). Carrier logins get only their own. */
export async function getCarrierDrivers(
  opts: { carrierId?: string; includeInactive?: boolean } = {},
): Promise<CarrierDriver[]> {
  const sb = await createClient();
  let q = sb.from("carrier_drivers").select("*");
  if (opts.carrierId) q = q.eq("carrier_id", opts.carrierId);
  if (!opts.includeInactive) q = q.eq("active", true);
  const { data, error } = await q.order("name");
  if (error) throw error;
  return (data ?? []).map(toDriver);
}

export async function getCarrierDriver(
  id: string,
): Promise<CarrierDriver | null> {
  if (!isUuid(id)) return null;
  const sb = await createClient();
  const { data } = await sb
    .from("carrier_drivers")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data ? toDriver(data) : null;
}

export class DuplicateCarrierDriverError extends Error {}

export async function saveCarrierDriver(input: {
  id?: string;
  carrierId: string;
  name: string;
  phone?: string;
  unitNumber?: string;
  active: boolean;
  notes?: string;
}): Promise<CarrierDriver> {
  const sb = await createClient();
  const row = {
    name: input.name.trim(),
    phone: input.phone?.trim() || null,
    unit_number: input.unitNumber?.trim() || null,
    active: input.active,
    notes: input.notes?.trim() || null,
  };
  const res = input.id
    ? await sb
        .from("carrier_drivers")
        .update(row)
        .eq("id", input.id)
        .eq("carrier_id", input.carrierId)
        .select("*")
        .single()
    : await sb
        .from("carrier_drivers")
        .insert({ ...row, carrier_id: input.carrierId })
        .select("*")
        .single();
  if (res.error) {
    if (res.error.code === "23505")
      throw new DuplicateCarrierDriverError(
        "This carrier already has a driver with this name",
      );
    throw res.error;
  }
  return toDriver(res.data);
}

/** Admin: set or clear the carrier driver on a job, damage, review or claim */
export type CarrierDriverRecord = "job" | "damage" | "review" | "claim";

export async function setRecordCarrierDriver(
  kind: CarrierDriverRecord,
  id: string,
  carrierDriverId: string | null,
): Promise<string | null> {
  if (!isUuid(id)) return null;
  const sb = await createClient();
  const { data, error } = await sb.rpc("admin_set_carrier_driver", {
    p_kind: kind,
    p_id: id,
    // null = clear it (the generated types don't allow null here)
    p_carrier_driver_id: carrierDriverId as unknown as string,
  });
  if (error) {
    if (/not found/i.test(error.message)) return null;
    throw error;
  }
  return data;
}

/* =========================================================
   Drivers tab
   ========================================================= */
export function carrierDriverScore(
  s: ScoringSettings,
  r: {
    damages: number;
    negativeReviews: number;
    positiveReviews: number;
    lateDeliveries: number;
    wrappingCorrections: number;
  },
) {
  const pt = (k: keyof typeof CARRIER_POINTS) => s[k] ?? CARRIER_POINTS[k];
  return (
    s.baseScore +
    r.damages * pt("carrierDamage") +
    r.negativeReviews * pt("carrierNegativeReview") +
    r.positiveReviews * pt("carrierPositiveReview") +
    r.lateDeliveries * pt("carrierLate") +
    r.wrappingCorrections * pt("wrappingCorrected")
  );
}

/**
 * One row per driver on the roster, best score first, plus the
 * "unassigned" row (carrier known, driver blank) when it has records.
 * Dates are job dates. Admins, or the carrier's own login.
 */
export async function getCarrierDriverStats(
  carrierId: string,
  range?: DateRange,
): Promise<{ rows: CarrierDriverStats[]; unassigned: CarrierDriverStats }> {
  const sb = await createClient();
  const [statsRes, drivers, scoring] = await Promise.all([
    sb.rpc("carrier_driver_stats", {
      p_carrier_id: carrierId,
      p_from: (range?.from ?? null) as unknown as string,
      p_to: (range?.to ?? null) as unknown as string,
    }),
    getCarrierDrivers({ carrierId, includeInactive: true }),
    getScoring(),
  ]);
  if (statsRes.error) throw statsRes.error;
  const byId = new Map(drivers.map((d) => [d.id, d]));

  const all = (statsRes.data ?? []).map((r): CarrierDriverStats => {
    const d = r.carrier_driver_id ? byId.get(r.carrier_driver_id) : undefined;
    const base = {
      damages: r.damages,
      negativeReviews: r.negative_reviews,
      positiveReviews: r.positive_reviews,
      lateDeliveries: r.on_time_known - r.on_time_yes,
      wrappingCorrections: r.wrapping_corrections,
    };
    return {
      driverId: r.carrier_driver_id ?? null,
      name: d?.name ?? "Unassigned",
      unitNumber: d?.unitNumber ?? null,
      active: d?.active ?? true,
      jobs: r.jobs,
      damageCost: Number(r.damage_cost),
      onTimeRate: r.on_time_known ? r.on_time_yes / r.on_time_known : null,
      ...base,
      score: carrierDriverScore(scoring, base),
    };
  });
  const unassigned = all.find((r) => r.driverId === null) ?? {
    driverId: null,
    name: "Unassigned",
    unitNumber: null,
    active: true,
    jobs: 0,
    damages: 0,
    damageCost: 0,
    negativeReviews: 0,
    positiveReviews: 0,
    onTimeRate: null,
    lateDeliveries: 0,
    wrappingCorrections: 0,
    score: scoring.baseScore,
  };
  const rows = all
    .filter((r) => r.driverId !== null)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { rows, unassigned };
}

/* =========================================================
   Wrapping corrected
   ========================================================= */
async function toCorrections(
  rows: (CorrectionRow & { jobs?: { job_number: string } | null })[],
  withPhotos: boolean,
): Promise<WrappingCorrection[]> {
  if (!rows.length) return [];
  const signed = new Map<string, string>();
  if (withPhotos) {
    const sb = await createClient();
    const paths = Array.from(new Set(rows.flatMap((r) => r.photo_paths)));
    const { data } = await sb.storage
      .from(FLEET_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_SECONDS);
    (data ?? []).forEach(
      (d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl),
    );
  }
  return rows.map((r) => ({
    id: r.id,
    carrierId: r.carrier_id,
    carrierDriverId: r.carrier_driver_id,
    jobId: r.job_id,
    jobNumber: r.jobs?.job_number,
    items: r.items,
    description: r.description,
    photos: r.photo_paths.map((p) => signed.get(p) ?? "").filter(Boolean),
    correctedOn: r.corrected_on,
    wrappingReportId: r.wrapping_report_id,
    createdBy: r.created_by,
    createdAt: r.created_at,
    deletedAt: r.deleted_at ?? undefined,
  }));
}

export async function getWrappingCorrections(
  opts: {
    carrierId?: string;
    jobId?: string;
    range?: DateRange;
    includeDeleted?: boolean;
    /** Carrier logins can't open our photos */
    withPhotos?: boolean;
  } = {},
): Promise<WrappingCorrection[]> {
  const sb = await createClient();
  let q = sb.from("wrapping_corrections").select("*, jobs(job_number)");
  if (opts.carrierId) q = q.eq("carrier_id", opts.carrierId);
  if (opts.jobId) q = q.eq("job_id", opts.jobId);
  if (opts.range?.from) q = q.gte("corrected_on", opts.range.from);
  if (opts.range?.to) q = q.lte("corrected_on", opts.range.to);
  if (!opts.includeDeleted) q = q.is("deleted_at", null);
  const { data, error } = await q
    .order("corrected_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return toCorrections(
    (data ?? []) as unknown as (CorrectionRow & {
      jobs: { job_number: string } | null;
    })[],
    opts.withPhotos ?? true,
  );
}

/** Job ids that have a (not deleted) wrapping correction, for the exports */
export async function getCorrectedJobIds(): Promise<Set<string>> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("wrapping_corrections")
    .select("job_id")
    .is("deleted_at", null)
    .limit(10000);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.job_id));
}

/** One entry: the credit + the improper wrapping report against our crew */
export async function createWrappingCorrection(input: {
  jobId: string;
  carrierDriverId: string;
  items: string;
  issues: string[];
  otherNote?: string;
  description: string;
  photoPaths: string[];
  correctedOn: string;
}): Promise<string> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("admin_create_wrapping_correction", {
    p_job_id: input.jobId,
    p_carrier_driver_id: input.carrierDriverId,
    p_items: input.items,
    p_issues: input.issues,
    p_other_note: (input.issues.includes("other")
      ? input.otherNote || null
      : null) as unknown as string,
    p_description: input.description,
    p_photo_paths: input.photoPaths,
    p_corrected_on: input.correctedOn,
  });
  if (error) throw error;
  return data;
}

export async function setWrappingCorrectionDeleted(
  id: string,
  deleted: boolean,
  reason?: string,
): Promise<string | null> {
  if (!isUuid(id)) return null;
  const sb = await createClient();
  const { data, error } = await sb.rpc(
    "admin_set_wrapping_correction_deleted",
    { p_id: id, p_deleted: deleted, p_reason: reason ?? "" },
  );
  if (error) {
    if (/not found/i.test(error.message)) return null;
    throw error;
  }
  return data;
}
