// File: src/app/(admin)/admin/wrapping-actions.ts
// (NEW file)

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import {
  findJobsByNumber,
  getUserById,
  saveWrappingIssues,
  setWrappingDeleted,
  updateWrapping,
} from "@/lib/data";
import { createWrappingFor } from "@/lib/services/wrapping";
import {
  wrappingIssuesSchema,
  wrappingUpdateSchema,
} from "@/lib/validation/wrapping";
import { toPathErrors } from "@/lib/validation/fleet";
import type { JobLookup } from "@/types";

export type WrappingActionResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | void;

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/driver", "layout");
}

function friendly(err: unknown) {
  console.error(err);
  const msg = String((err as { message?: unknown })?.message ?? "");
  if (/reason is required|choose a|not allowed/i.test(msg))
    return { error: msg };
  return { error: "Couldn't save. Please try again." };
}

export async function adminFindJobsAction(query: string): Promise<JobLookup[]> {
  await requireRole("admin");
  return findJobsByNumber(String(query ?? "").slice(0, 40));
}

export async function adminCreateWrappingAction(
  input: unknown,
): Promise<WrappingActionResult> {
  const admin = await requireRole("admin");
  const res = await createWrappingFor(admin, input);
  if (!res.ok) return { error: res.error, fieldErrors: res.fieldErrors };
  redirect(`/admin/jobs/${res.jobId}#wrapping`);
}

/** Change who it counts against and / or link a damage on the same job */
export async function updateWrappingAction(
  input: unknown,
): Promise<{ error?: string; fieldErrors?: Record<string, string> }> {
  await requireRole("admin");
  const parsed = wrappingUpdateSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toPathErrors(parsed.error) };
  const d = parsed.data;
  const driver = await getUserById(d.attributedDriverId);
  if (!driver || driver.role !== "driver")
    return { fieldErrors: { attributedDriverId: "Choose a driver" } };
  try {
    const jobId = await updateWrapping(
      d.id,
      d.attributedDriverId,
      d.damageId,
      d.reason,
    );
    if (!jobId) return { error: "Record not found." };
  } catch (err) {
    return friendly(err);
  }
  refresh();
  return {};
}

export async function setWrappingDeletedAction(
  id: string,
  deleted: boolean,
  reason?: string,
): Promise<{ error?: string; fieldErrors?: Record<string, string> }> {
  await requireRole("admin");
  if (deleted && (reason ?? "").trim().length < 3)
    return { fieldErrors: { reason: "Give a reason" } };
  try {
    const jobId = await setWrappingDeleted(id, deleted, reason);
    if (!jobId) return { error: "Record not found." };
  } catch (err) {
    return friendly(err);
  }
  refresh();
  return {};
}

/** Admin → Settings: the list of wrapping problems */
export async function saveWrappingIssuesAction(
  input: unknown,
): Promise<{ error?: string }> {
  await requireRole("admin");
  const parsed = wrappingIssuesSchema.safeParse(input);
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Please check the list.",
    };
  const keys = parsed.data.map((i) => i.key);
  const labels = parsed.data.map((i) => i.label.toLowerCase());
  if (keys.includes("other"))
    return { error: '"Other" is always offered. Remove it from the list.' };
  if (
    new Set(keys).size !== keys.length ||
    new Set(labels).size !== labels.length
  )
    return { error: "Two problems have the same name." };
  try {
    await saveWrappingIssues(parsed.data);
  } catch (err) {
    return friendly(err);
  }
  refresh();
  return {};
}
