// File: src/lib/audit.ts
// (REPLACE the whole file)

import {
  WRAPPING_FOUND_AT_LABELS,
  type AuditAction,
  type EntityType,
  type WrappingFoundAt,
} from "@/types";
import { formatDateTimeET } from "@/lib/format";

export const ENTITY_LABELS: Record<EntityType, string> = {
  job: "Job",
  pre_damage: "Pre-existing damage",
  damage: "Damage incident",
  review: "Review",
  upsell: "Upsell",
  carrier_claim: "Carrier claim",
  document: "Document",
  offload: "Offload",
  wrapping: "Wrapping report",
  wrapping_correction: "Wrapping corrected",
};

export const ACTION_LABELS: Record<AuditAction, string> = {
  create: "Created",
  update: "Corrected",
  delete: "Deleted",
  restore: "Restored",
  verify: "Verified",
  unverify: "Unverified",
};

/** Database column names → readable labels */
const FIELD_LABELS: Record<string, string> = {
  item: "Item",
  location: "Location on item",
  description: "Description",
  notes: "Notes",
  customer_name: "Customer name",
  customer_shown: "Customer shown",
  delivered_by: "Delivered by",
  on_time_pickup: "On-time pickup",
  on_time_delivery: "On-time delivery",
  verified: "Verified",
  deleted_at: "Deleted",
  platform: "Platform",
  stars: "Stars",
  driver_mentioned: "Driver mentioned",
  link: "Link",
  type: "Type",
  amount: "Amount",
  claim_filed: "Claim filed",
  estimated_cost: "Estimated cost",
  claim_amount: "Claim amount",
  delivery_date: "Delivery date",
  job_number: "Job number",
  origin_city: "Origin city",
  origin_state: "Origin state",
  dest_city: "Destination city",
  dest_state: "Destination state",
  driver_id: "Driver",
  crew_ids: "Crew",
  paid_amount: "Paid",
  charged_back_amount: "Charged back",
  status: "Status",
  damage_date: "Damage date",
  source: "Source",
  photo: "Photos",
  signature: "Signature",
  screenshot: "Screenshot",
  destination: "Offloaded at",
  storage_facility: "Storage facility",
  storage_address: "Storage address",
  storage_unit: "Storage unit",
  carrier_id: "Carrier",
  note: "Note",
  forms: "Paperwork",
  reported_on: "Date reported",
  reported_by: "Reported by",
  attributed_to: "Attributed to",
  attributed_driver_id: "Attributed driver",
  rep_id: "Sales rep",
  counts_for_driver: "Counts for driver",
  reason: "Reason",
  review_date: "Review date",
  items: "Item(s)",
  issues: "Problems",
  other_note: "Other problem",
  found_on: "Date found",
  found_at: "Where found",
  damage_id: "Linked damage",
  carrier_driver_id: "Carrier driver",
  corrected_on: "Date corrected",
  captured_at_device: "Offload time",
  address: "Location",
};

/** Internal columns that aren't useful in the history */
const HIDDEN = new Set([
  "id",
  "job_id",
  "created_by",
  "locked",
  "received_at_server",
  "captured_at_device",
  "synced_offline",
  "lat",
  "lng",
  "verified",
  "deleted_at",
  "updated_at",
  "created_at",
  "entered_by",
  "import_batch",
  "uploaded_by",
  "path",
  "office_entered",
  "accuracy",
  "address",
  "added_by_admin",
  "wrapping_report_id",
  "entered_by_office",
]);

/** Shown on changes to an office-entered offload (the admin typed them) */
const OFFICE_OFFLOAD_KEYS = new Set(["captured_at_device", "address"]);

/** File paths aren't readable; show "3 photos" / "Yes" instead */
const isFileKey = (k: string) =>
  /(_path|_paths|photos|signature|screenshot)$/.test(k);

const humanize = (k: string) =>
  FIELD_LABELS[k] ??
  k
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

const VALUE_LABELS: Record<string, string> = {
  drs: "DRS crew",
  partner: "Partner",
  driver: "Driver report",
  customer_call: "Customer call",
  claim: "Claim",
  inspection: "Inspection",
  open: "Open",
  submitted: "Submitted to carrier",
  paid: "Paid",
  closed: "Closed",
  other: "Other",
  customer: "Customer delivery",
  warehouse: "Our warehouse",
  storage: "Storage unit",
  carrier: "Partner carrier handoff",
  pickup: "Pickup crew",
  delivery: "Delivery crew",
};

/** Offload paperwork: "Bill of Lading: 2 pages · Inventory list: missing" */
function formsSummary(v: unknown) {
  if (!Array.isArray(v) || !v.length) return "—";
  return v
    .map((f: { name?: string; pages?: unknown[] }) => {
      const n = Array.isArray(f.pages) ? f.pages.length : 0;
      return `${f.name ?? "Form"}: ${n ? `${n} page${n === 1 ? "" : "s"}` : "missing"}`;
    })
    .join(" · ");
}

/** Wrapping report fields that need their own wording */
function wrappingValue(k: string, v: unknown): string | undefined {
  if (k === "found_at" && typeof v === "string")
    return WRAPPING_FOUND_AT_LABELS[v as WrappingFoundAt] ?? v;
  if (k === "issues" && Array.isArray(v))
    return v.length
      ? v
          .map((x) =>
            String(x)
              .replace(/_/g, " ")
              .replace(/^./, (c) => c.toUpperCase()),
          )
          .join(", ")
      : "—";
  return undefined;
}

export function formatAuditValue(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && VALUE_LABELS[v]) return VALUE_LABELS[v];
  return String(v);
}

export function diffLines(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  /** The record's type: an offload's typed location and time are shown (office entries) */
  entity?: string,
) {
  const keys = Array.from(
    new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]),
  ).filter(
    (k) =>
      (!HIDDEN.has(k) ||
        k === "verified" ||
        k === "deleted_at" ||
        (OFFICE_OFFLOAD_KEYS.has(k) && entity === "offload")) &&
      !isFileKey(k),
  );
  // "Deleted" reads better as Yes / No than as a timestamp
  const val = (k: string, v: unknown) =>
    k === "deleted_at"
      ? v
        ? "Yes"
        : "No"
      : k === "forms"
        ? formsSummary(v)
        : k === "captured_at_device" && typeof v === "string"
          ? formatDateTimeET(v)
          : (wrappingValue(k, v) ?? formatAuditValue(v));
  return keys.map((k) => ({
    field: humanize(k),
    from: val(k, before?.[k]),
    to: val(k, after?.[k]),
  }));
}

function fileValue(v: unknown) {
  if (Array.isArray(v))
    return v.length ? `${v.length} photo${v.length === 1 ? "" : "s"}` : "—";
  return v ? "Yes" : "—";
}

/** Readable fields for a "Created" entry (no ids, timestamps or file paths) */
export function createdLines(after: Record<string, unknown> | null) {
  return Object.entries(after ?? {})
    .filter(([k, v]) => !HIDDEN.has(k) && v !== null && v !== "")
    .map(([k, v]) => ({
      field: isFileKey(k) ? humanize(k.replace(/_paths?$/, "")) : humanize(k),
      value: isFileKey(k)
        ? fileValue(v)
        : k === "forms"
          ? formsSummary(v)
          : (wrappingValue(k, v) ?? formatAuditValue(v)),
    }));
}
