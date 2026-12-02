// File: src/app/(admin)/admin/cost-range-actions.ts
// (REPLACE the whole file)

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { deleteCostRange, getCostRanges, saveCostRange } from "@/lib/data";
import { formatDate } from "@/lib/format";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a date");

const rangeSchema = z
  .object({
    id: z.string().uuid().optional(),
    sourceId: z.string().uuid({ message: "Select a source" }),
    startDate: day,
    endDate: day,
    mode: z.enum(["per_lead", "total"], { message: "Choose a cost type" }),
    amount: z
      .number({ message: "Enter an amount" })
      .min(0, "Can't be negative")
      .max(10_000_000),
    note: z.string().trim().max(300).optional(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date",
  });
export type CostRangeInput = z.infer<typeof rangeSchema>;

export type CostRangeResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/sales", "layout");
}

export async function saveCostRangeAction(
  input: CostRangeInput,
): Promise<CostRangeResult> {
  await requireRole("admin");
  const parsed = rangeSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? "form");
      if (!fieldErrors[k]) fieldErrors[k] = i.message;
    }
    return { fieldErrors };
  }
  try {
    await saveCostRange(parsed.data);
  } catch (err) {
    // Database errors come back as plain objects, not Error instances
    const msg = String((err as { message?: unknown })?.message ?? "");
    if (/already has a date-range cost/i.test(msg)) {
      // Name the range that's in the way, so it's clear which one to edit
      const d = parsed.data;
      const clash = (await getCostRanges().catch(() => [])).find(
        (r) =>
          r.sourceId === d.sourceId &&
          r.id !== d.id &&
          r.startDate <= d.endDate &&
          r.endDate >= d.startDate,
      );
      const when = clash
        ? ` (${formatDate(clash.startDate)} – ${formatDate(clash.endDate)})`
        : "";
      return {
        fieldErrors: {
          startDate: `This source already has a date-range cost that covers some of these dates${when}. Edit or shorten that one first, then save this one.`,
        },
      };
    }
    console.error(err);
    return {
      error: msg ? `Couldn't save: ${msg}` : "Couldn't save. Please try again.",
    };
  }
  refresh();
  return {};
}

export async function deleteCostRangeAction(
  id: string,
): Promise<CostRangeResult> {
  await requireRole("admin");
  if (!z.string().uuid().safeParse(id).success)
    return { error: "Cost range not found." };
  try {
    await deleteCostRange(id);
  } catch (err) {
    console.error(err);
    return { error: "Couldn't delete. Please try again." };
  }
  refresh();
  return {};
}
