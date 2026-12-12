// File: src/lib/data/exports.ts
// (NEW file)

import { createClient } from "@/lib/supabase/server";
import { getUsers } from "./users";
import { getCarriers } from "./carriers";
import { getCarrierDrivers, getCorrectedJobIds } from "./carrier-drivers";
import {
  DAMAGE_ATTRIBUTION_LABELS,
  DAMAGE_SOURCE_LABELS,
  REVIEW_PLATFORM_LABELS,
  reviewTone,
  type DamageAttribution,
  type DamageSource,
  type DateRange,
  type ReviewPlatform,
} from "@/types";

/** Damages and reviews exports (Admin → Reports) */
export type ExportFilters = {
  range?: DateRange;
  carrierId?: string;
  /** a carrier driver id, or "unassigned" (carrier known, driver blank) */
  carrierDriver?: string;
  /** "yes" = the job has a wrapping correction, "no" = it doesn't */
  wrapping?: "yes" | "no";
};

type JobBits = {
  job_number: string;
  date: string;
  driver_id: string;
  delivered_by: string;
  carrier_id: string | null;
  carrier_driver_id: string | null;
};
const JOB_BITS =
  "jobs!inner(job_number, date, driver_id, delivered_by, carrier_id, carrier_driver_id)";

async function lookups() {
  const [users, carriers, drivers, corrected] = await Promise.all([
    getUsers(),
    getCarriers(),
    getCarrierDrivers({ includeInactive: true }),
    getCorrectedJobIds(),
  ]);
  return {
    user: new Map(users.map((u) => [u.id, u.name])),
    carrier: new Map(carriers.map((c) => [c.id, c.companyName])),
    driver: new Map(drivers.map((d) => [d.id, d.name])),
    corrected,
  };
}

/** Shared filter: carrier, carrier driver, wrapping corrected */
function keep(
  f: ExportFilters,
  carrierId: string | null,
  carrierDriverId: string | null,
  corrected: boolean,
) {
  if (f.carrierId && carrierId !== f.carrierId) return false;
  if (f.carrierDriver === "unassigned") {
    if (!carrierId || carrierDriverId) return false;
  } else if (f.carrierDriver && carrierDriverId !== f.carrierDriver)
    return false;
  if (f.wrapping === "yes" && !corrected) return false;
  if (f.wrapping === "no" && corrected) return false;
  return true;
}

export async function getDamageExport(f: ExportFilters) {
  const sb = await createClient();
  let q = sb
    .from("damage_incidents")
    .select(`*, ${JOB_BITS}`)
    .is("deleted_at", null);
  if (f.range?.from) q = q.gte("jobs.date", f.range.from);
  if (f.range?.to) q = q.lte("jobs.date", f.range.to);
  const [res, l] = await Promise.all([
    q.order("created_at", { ascending: false }).limit(10000),
    lookups(),
  ]);
  if (res.error) throw res.error;

  type Row = {
    job_id: string;
    item: string;
    description: string;
    estimated_cost: number;
    claim_filed: boolean;
    damage_date: string | null;
    reported_on: string | null;
    created_at: string;
    source: string;
    attributed_to: string | null;
    attributed_driver_id: string | null;
    carrier_id: string | null;
    carrier_driver_id: string | null;
    jobs: JobBits;
  };
  return ((res.data ?? []) as unknown as Row[])
    .map((d) => {
      const j = d.jobs;
      const jobCarrier = j.delivered_by === "partner" ? j.carrier_id : null;
      // A damage attributed to a carrier uses that carrier; others show the job's partner carrier
      const carrierId =
        d.attributed_to === "carrier" ? d.carrier_id : jobCarrier;
      const carrierDriverId = carrierId
        ? (d.carrier_driver_id ??
          (carrierId === jobCarrier ? j.carrier_driver_id : null))
        : null;
      const corrected = l.corrected.has(d.job_id);
      return { d, j, carrierId, carrierDriverId, corrected };
    })
    .filter((x) => keep(f, x.carrierId, x.carrierDriverId, x.corrected))
    .map(({ d, j, carrierId, carrierDriverId, corrected }) => ({
      jobNumber: j.job_number,
      jobDate: j.date,
      damageDate: d.damage_date ?? "",
      reportedOn: d.reported_on ?? d.created_at.slice(0, 10),
      item: d.item,
      description: d.description,
      estimatedCost: Number(d.estimated_cost),
      claimFiled: d.claim_filed ? "Yes" : "No",
      source: DAMAGE_SOURCE_LABELS[d.source as DamageSource] ?? d.source ?? "",
      attributedTo: d.attributed_to
        ? DAMAGE_ATTRIBUTION_LABELS[d.attributed_to as DamageAttribution]
        : "Driver report",
      drsDriver:
        d.attributed_to === "carrier"
          ? ""
          : (l.user.get(d.attributed_driver_id ?? j.driver_id) ?? ""),
      carrier: carrierId ? (l.carrier.get(carrierId) ?? "") : "",
      carrierDriver: carrierId
        ? carrierDriverId
          ? (l.driver.get(carrierDriverId) ?? "")
          : "Unassigned"
        : "",
      wrappingCorrected: corrected ? "Yes" : "No",
    }));
}

export async function getReviewExport(f: ExportFilters) {
  const sb = await createClient();
  let q = sb.from("reviews").select(`*, ${JOB_BITS}`).is("deleted_at", null);
  if (f.range?.from) q = q.gte("jobs.date", f.range.from);
  if (f.range?.to) q = q.lte("jobs.date", f.range.to);
  const [res, l] = await Promise.all([
    q.order("created_at", { ascending: false }).limit(10000),
    lookups(),
  ]);
  if (res.error) throw res.error;

  type Row = {
    job_id: string;
    platform: string;
    stars: number;
    driver_mentioned: boolean;
    verified: boolean;
    link: string | null;
    review_date: string | null;
    created_at: string;
    rep_id: string | null;
    counts_for_driver: boolean;
    carrier_driver_id: string | null;
    jobs: JobBits;
  };
  return ((res.data ?? []) as unknown as Row[])
    .map((r) => {
      const j = r.jobs;
      const carrierId = j.delivered_by === "partner" ? j.carrier_id : null;
      const carrierDriverId = carrierId
        ? (r.carrier_driver_id ?? j.carrier_driver_id)
        : null;
      const corrected = l.corrected.has(r.job_id);
      return { r, j, carrierId, carrierDriverId, corrected };
    })
    .filter((x) => keep(f, x.carrierId, x.carrierDriverId, x.corrected))
    .map(({ r, j, carrierId, carrierDriverId, corrected }) => {
      const tone = reviewTone(r.stars);
      return {
        jobNumber: j.job_number,
        jobDate: j.date,
        reviewDate: r.review_date ?? r.created_at.slice(0, 10),
        platform:
          REVIEW_PLATFORM_LABELS[r.platform as ReviewPlatform] ?? r.platform,
        stars: r.stars,
        rating: tone.charAt(0).toUpperCase() + tone.slice(1),
        driverNamed: r.driver_mentioned ? "Yes" : "No",
        drsDriver: l.user.get(j.driver_id) ?? "",
        salesRep: r.rep_id ? (l.user.get(r.rep_id) ?? "") : "",
        countsForDriver: r.counts_for_driver ? "Yes" : "No",
        carrier: carrierId ? (l.carrier.get(carrierId) ?? "") : "",
        carrierDriver: carrierId
          ? carrierDriverId
            ? (l.driver.get(carrierDriverId) ?? "")
            : "Unassigned"
          : "",
        wrappingCorrected: corrected ? "Yes" : "No",
        verified: r.verified ? "Yes" : "No",
        link: r.link ?? "",
      };
    });
}
