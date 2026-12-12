// File: src/lib/validation/wrapping.ts
// (NEW file)

import { z } from "zod";

const key = z.string().regex(/^[a-z0-9_]{1,40}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date");

/** Server-side: photos are already uploaded (storage paths) */
export const wrappingSchema = z
  .object({
    jobId: z.string().uuid({ message: "Find the job" }),
    items: z
      .string()
      .trim()
      .min(2, "Enter the item(s)")
      .max(300, "Keep it under 300 characters"),
    issues: z.array(key).min(1, "Pick at least one problem").max(40),
    otherNote: z.string().trim().max(500).optional(),
    photoPaths: z
      .array(z.string().min(1).max(300))
      .min(1, "Add at least 1 photo")
      .max(10, "Up to 10 photos"),
    foundOn: day,
    foundAt: z.enum(["delivery", "warehouse", "carrier_handoff", "customer"], {
      message: "Choose where it was found",
    }),
    attributedDriverId: z.string().uuid().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.issues.includes("other") && !d.otherNote)
      ctx.addIssue({
        code: "custom",
        path: ["otherNote"],
        message: "Describe the other problem",
      });
  });
export type WrappingInput = z.infer<typeof wrappingSchema>;

export const wrappingUpdateSchema = z.object({
  id: z.string().uuid(),
  attributedDriverId: z.string().uuid({ message: "Choose a driver" }),
  damageId: z.string().uuid().nullable(),
  reason: z.string().trim().min(3, "Give a reason").max(300),
});

export const wrappingIssuesSchema = z
  .array(
    z.object({
      key,
      label: z.string().trim().min(2, "Enter the problem").max(80),
    }),
  )
  .min(1, "Keep at least one problem")
  .max(40, "Up to 40 problems");
