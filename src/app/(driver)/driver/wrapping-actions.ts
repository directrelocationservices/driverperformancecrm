// File: src/app/(driver)/driver/wrapping-actions.ts
// (NEW file)

"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { findJobsByNumber } from "@/lib/data";
import { createWrappingFor } from "@/lib/services/wrapping";
import type { JobLookup } from "@/types";

export async function driverFindJobsAction(
  query: string,
): Promise<JobLookup[]> {
  await requireRole("driver");
  return findJobsByNumber(String(query ?? "").slice(0, 40));
}

/** A delivery driver reports a load that wasn't wrapped properly */
export async function driverCreateWrappingAction(
  input: unknown,
): Promise<{ error?: string; fieldErrors?: Record<string, string> } | void> {
  const user = await requireRole("driver");
  const res = await createWrappingFor(user, input);
  if (!res.ok) return { error: res.error, fieldErrors: res.fieldErrors };
  redirect("/driver/wrapping?saved=1");
}
