// File: src/lib/services/wrapping.ts
// (NEW file)

import { revalidatePath } from "next/cache";
import {
  createWrappingReport,
  getJobLookup,
  getUserById,
  getWrappingIssues,
} from "@/lib/data";
import { wrappingSchema } from "@/lib/validation/wrapping";
import { toPathErrors } from "@/lib/validation/fleet";
import { isFleetPathFor } from "@/lib/evidence/paths";
import type { User } from "@/types";

export type WrappingResult =
  | { ok: true; id: string; jobId: string }
  | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Admins and drivers. Drivers can't choose who it counts against (the job's lead driver). */
export async function createWrappingFor(
  user: User,
  raw: unknown,
): Promise<WrappingResult> {
  const parsed = wrappingSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, fieldErrors: toPathErrors(parsed.error) };
  const d = parsed.data;

  const job = await getJobLookup(d.jobId);
  if (!job) return { ok: false, fieldErrors: { jobId: "Job not found" } };

  // Only problems from the Settings list (plus "Other")
  const allowed = new Set([
    ...(await getWrappingIssues()).map((i) => i.key),
    "other",
  ]);
  const issues = Array.from(new Set(d.issues)).filter((k) => allowed.has(k));
  if (!issues.length)
    return { ok: false, fieldErrors: { issues: "Pick at least one problem" } };

  if (!d.photoPaths.every((p) => isFleetPathFor(p, "wrapping", user.id)))
    return {
      ok: false,
      error: "A photo didn't upload correctly. Please try again.",
    };

  let attributedDriverId: string | undefined;
  if (user.role === "admin" && d.attributedDriverId) {
    const driver = await getUserById(d.attributedDriverId);
    if (!driver || driver.role !== "driver")
      return {
        ok: false,
        fieldErrors: { attributedDriverId: "Choose a driver" },
      };
    attributedDriverId = driver.id;
  }

  try {
    const rec = await createWrappingReport({
      jobId: job.id,
      items: d.items,
      issues,
      otherNote: d.otherNote,
      photoPaths: d.photoPaths,
      foundOn: d.foundOn,
      foundAt: d.foundAt,
      attributedDriverId,
    });
    revalidatePath("/admin", "layout");
    revalidatePath("/driver", "layout");
    return { ok: true, id: rec.id, jobId: job.id };
  } catch (err) {
    console.error(err);
    return { ok: false, error: "Couldn't save. Please try again." };
  }
}
