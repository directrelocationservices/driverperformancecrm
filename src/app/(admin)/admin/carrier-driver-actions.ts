// File: src/app/(admin)/admin/carrier-driver-actions.ts
// (NEW file)

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import {
  createWrappingCorrection,
  DuplicateCarrierDriverError,
  getCarrier,
  getWrappingIssues,
  saveCarrierDriver,
  setRecordCarrierDriver,
  setWrappingCorrectionDeleted,
  type CarrierDriverRecord,
} from "@/lib/data";
import {
  carrierDriverSchema,
  wrappingCorrectionSchema,
} from "@/lib/validation/carrier-drivers";
import { toPathErrors } from "@/lib/validation/fleet";
import { isFleetPathFor } from "@/lib/evidence/paths";

type Result = { error?: string; fieldErrors?: Record<string, string> };

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/carrier", "layout");
  revalidatePath("/driver", "layout");
}

/** Database messages that are safe and useful to show */
function friendly(err: unknown): Result {
  console.error(err);
  const msg = String((err as { message?: unknown })?.message ?? "");
  if (
    /choose a driver from this carrier|not a partner job|choose an active driver|reason is required|job not found/i.test(
      msg,
    )
  )
    return { error: msg };
  return { error: "Couldn't save. Please try again." };
}

/** Add or edit a driver on a carrier's roster (deactivate = active false) */
export async function saveCarrierDriverAction(input: unknown): Promise<Result> {
  await requireRole("admin");
  const parsed = carrierDriverSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toPathErrors(parsed.error) };
  if (!(await getCarrier(parsed.data.carrierId)))
    return { error: "Carrier not found." };
  try {
    await saveCarrierDriver(parsed.data);
  } catch (err) {
    if (err instanceof DuplicateCarrierDriverError)
      return { fieldErrors: { name: err.message } };
    return friendly(err);
  }
  refresh();
  return {};
}

/** Set or clear the carrier driver on a job, damage, review or claim */
export async function setRecordCarrierDriverAction(
  kind: CarrierDriverRecord,
  id: string,
  carrierDriverId: string | null,
): Promise<Result> {
  await requireRole("admin");
  if (!["job", "damage", "review", "claim"].includes(kind))
    return { error: "Not allowed." };
  try {
    const jobId = await setRecordCarrierDriver(
      kind,
      id,
      carrierDriverId || null,
    );
    if (!jobId) return { error: "Record not found." };
  } catch (err) {
    return friendly(err);
  }
  refresh();
  return {};
}

/** Wrapping corrected: credit for the carrier driver + a report against our crew */
export async function createWrappingCorrectionAction(
  input: unknown,
): Promise<Result | void> {
  const admin = await requireRole("admin");
  const parsed = wrappingCorrectionSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toPathErrors(parsed.error) };
  const d = parsed.data;

  const allowed = new Set([
    ...(await getWrappingIssues()).map((i) => i.key),
    "other",
  ]);
  const issues = Array.from(new Set(d.issues)).filter((k) => allowed.has(k));
  if (!issues.length)
    return { fieldErrors: { issues: "Pick what our crew got wrong" } };
  if (!d.photoPaths.every((p) => isFleetPathFor(p, "wrapping", admin.id)))
    return { error: "A photo didn't upload correctly. Please try again." };

  try {
    await createWrappingCorrection({ ...d, issues });
  } catch (err) {
    return friendly(err);
  }
  refresh();
  redirect(`/admin/carriers/${d.carrierId}?tab=wrapping`);
}

export async function setWrappingCorrectionDeletedAction(
  id: string,
  deleted: boolean,
  reason?: string,
): Promise<Result> {
  await requireRole("admin");
  if (deleted && (reason ?? "").trim().length < 3)
    return { fieldErrors: { reason: "Give a reason" } };
  try {
    const jobId = await setWrappingCorrectionDeleted(id, deleted, reason);
    if (!jobId) return { error: "Record not found." };
  } catch (err) {
    return friendly(err);
  }
  refresh();
  return {};
}
