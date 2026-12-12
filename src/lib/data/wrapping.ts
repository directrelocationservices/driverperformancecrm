// File: src/lib/data/wrapping.ts
// (REPLACE the whole file)

import { createClient } from "@/lib/supabase/server";
import { FLEET_BUCKET } from "@/lib/evidence/paths";
import type { Json, Tables } from "@/types/supabase";
import {
  DEFAULT_WRAPPING_ISSUES,
  type DateRange,
  type JobLookup,
  type WrappingFoundAt,
  type WrappingIssue,
  type WrappingReport,
} from "@/types";

type Row = Tables<"wrapping_reports">;
const SIGNED_URL_SECONDS = 60 * 60;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/* =========================================================
   Issue list (Admin → Settings)
   ========================================================= */
export async function getWrappingIssues(): Promise<WrappingIssue[]> {
  const sb = await createClient();
  const { data } = await sb.rpc("get_wrapping_issues");
  const list = Array.isArray(data)
    ? (data as unknown as Partial<WrappingIssue>[])
    : [];
  const items = list
    .filter(
      (i) => i && typeof i.key === "string" && typeof i.label === "string",
    )
    .map((i) => ({ key: i.key!, label: i.label! }));
  return items.length ? items : DEFAULT_WRAPPING_ISSUES;
}

export async function saveWrappingIssues(items: WrappingIssue[]) {
  const sb = await createClient();
  const { error } = await sb
    .from("settings")
    .update({ wrapping_issues: items as unknown as NonNullable<Json> })
    .eq("id", 1);
  if (error) throw error;
}

/* =========================================================
   Reports
   ========================================================= */
async function toReports(
  rows: (Row & { jobs?: { job_number: string } | null })[],
): Promise<WrappingReport[]> {
  if (!rows.length) return [];
  const sb = await createClient();
  const paths = Array.from(new Set(rows.flatMap((r) => r.photo_paths)));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await sb.storage
      .from(FLEET_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_SECONDS);
    (data ?? []).forEach(
      (d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl),
    );
  }
  // Reports created from a carrier's "Wrapping corrected" entry (admins only see these)
  const { data: links } = await sb
    .from("wrapping_corrections")
    .select("id, carrier_driver_id, wrapping_report_id")
    .in(
      "wrapping_report_id",
      rows.map((r) => r.id),
    );
  const linkOf = new Map(
    (links ?? []).map((l) => [l.wrapping_report_id, l] as const),
  );
  return rows.map((r) => ({
    correctionId: linkOf.get(r.id)?.id ?? null,
    correctionDriverId: linkOf.get(r.id)?.carrier_driver_id ?? null,
    id: r.id,
    jobId: r.job_id,
    jobNumber: r.jobs?.job_number,
    items: r.items,
    issues: r.issues,
    otherNote: r.other_note ?? undefined,
    photos: r.photo_paths.map((p) => signed.get(p) ?? "").filter(Boolean),
    foundOn: r.found_on,
    foundAt: r.found_at as WrappingFoundAt,
    attributedDriverId: r.attributed_driver_id,
    damageId: r.damage_id,
    reportedBy: r.reported_by,
    createdAt: r.created_at,
    deletedAt: r.deleted_at ?? undefined,
  }));
}

export async function getWrappingReports(
  opts: {
    jobId?: string;
    driverId?: string;
    reportedBy?: string;
    range?: DateRange;
    includeDeleted?: boolean;
    limit?: number;
  } = {},
): Promise<WrappingReport[]> {
  const sb = await createClient();
  let q = sb.from("wrapping_reports").select("*, jobs(job_number)");
  if (opts.jobId) q = q.eq("job_id", opts.jobId);
  if (opts.driverId) q = q.eq("attributed_driver_id", opts.driverId);
  if (opts.reportedBy) q = q.eq("reported_by", opts.reportedBy);
  if (opts.range?.from) q = q.gte("found_on", opts.range.from);
  if (opts.range?.to) q = q.lte("found_on", opts.range.to);
  if (!opts.includeDeleted) q = q.is("deleted_at", null);
  const { data, error } = await q
    .order("found_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 500);
  if (error) throw error;
  return toReports(
    (data ?? []) as unknown as (Row & {
      jobs: { job_number: string } | null;
    })[],
  );
}

/** Reports counted against a driver in the period (for the score) */
export async function countWrappingReports(
  driverId: string,
  range?: DateRange,
): Promise<number> {
  const sb = await createClient();
  let q = sb
    .from("wrapping_reports")
    .select("id", { count: "exact", head: true })
    .eq("attributed_driver_id", driverId)
    .is("deleted_at", null);
  if (range?.from) q = q.gte("found_on", range.from);
  if (range?.to) q = q.lte("found_on", range.to);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

export async function createWrappingReport(input: {
  jobId: string;
  items: string;
  issues: string[];
  otherNote?: string;
  photoPaths: string[];
  foundOn: string;
  foundAt: WrappingFoundAt;
  /** Admins only (the database uses the job's lead driver for drivers) */
  attributedDriverId?: string;
  damageId?: string;
}): Promise<{ id: string }> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("wrapping_reports")
    .insert({
      job_id: input.jobId,
      items: input.items,
      issues: input.issues,
      other_note: input.issues.includes("other")
        ? input.otherNote || null
        : null,
      photo_paths: input.photoPaths,
      found_on: input.foundOn,
      found_at: input.foundAt,
      // filled in by the database from the job when left empty
      attributed_driver_id: (input.attributedDriverId ??
        null) as unknown as string,
      damage_id: input.damageId ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id };
}

/** Admin: who it counts against, and the linked damage */
export async function updateWrapping(
  id: string,
  attributedDriverId: string,
  damageId: string | null,
  reason: string,
): Promise<string | null> {
  if (!isUuid(id)) return null;
  const sb = await createClient();
  const { data, error } = await sb.rpc("admin_update_wrapping", {
    p_id: id,
    p_attributed_driver_id: attributedDriverId,
    // null = no linked damage (the generated types don't allow null here)
    p_damage_id: damageId as unknown as string,
    p_reason: reason,
  });
  if (error) {
    if (/not found/i.test(error.message)) return null;
    throw error;
  }
  return data;
}

export async function setWrappingDeleted(
  id: string,
  deleted: boolean,
  reason?: string,
): Promise<string | null> {
  if (!isUuid(id)) return null;
  const sb = await createClient();
  const { data, error } = await sb.rpc("admin_set_wrapping_deleted", {
    p_id: id,
    p_deleted: deleted,
    p_reason: reason ?? "",
  });
  if (error) {
    if (/not found/i.test(error.message)) return null;
    throw error;
  }
  return data;
}

/** Any job by its number (drivers can report on another crew's load) */
export async function findJobsByNumber(query: string): Promise<JobLookup[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const sb = await createClient();
  const { data, error } = await sb.rpc("find_jobs_by_number", { p_number: q });
  if (error) throw error;
  return (data ?? []).map((j) => ({
    id: j.id,
    jobNumber: j.job_number,
    date: j.date,
    origin: j.origin,
    destination: j.destination,
    leadDriverId: j.lead_driver_id,
    leadDriverName: j.lead_driver_name,
  }));
}

export async function getJobLookup(jobId: string): Promise<JobLookup | null> {
  if (!isUuid(jobId)) return null;
  const sb = await createClient();
  const { data } = await sb
    .from("jobs")
    .select("id, job_number")
    .eq("id", jobId)
    .maybeSingle();
  if (!data) return null;
  return (
    (await findJobsByNumber(data.job_number)).find((j) => j.id === jobId) ??
    null
  );
}

/* =========================================================
   Dashboard: counts per driver and per issue
   ========================================================= */
export function summarizeWrapping(reports: WrappingReport[]) {
  const byDriver = new Map<
    string,
    { total: number; issues: Record<string, number> }
  >();
  const byIssue = new Map<string, number>();
  for (const r of reports) {
    const d = byDriver.get(r.attributedDriverId) ?? { total: 0, issues: {} };
    d.total++;
    for (const k of r.issues) {
      d.issues[k] = (d.issues[k] ?? 0) + 1;
      byIssue.set(k, (byIssue.get(k) ?? 0) + 1);
    }
    byDriver.set(r.attributedDriverId, d);
  }
  return {
    byDriver: Array.from(byDriver, ([driverId, v]) => ({
      driverId,
      ...v,
    })).sort((a, b) => b.total - a.total),
    byIssue: Array.from(byIssue, ([key, count]) => ({ key, count })).sort(
      (a, b) => b.count - a.count,
    ),
  };
}
