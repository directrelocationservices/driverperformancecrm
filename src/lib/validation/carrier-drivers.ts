// File: src/lib/validation/carrier-drivers.ts
// (NEW file)

import { z } from "zod";

const opt = (max: number) => z.string().trim().max(max).optional();

export const carrierDriverSchema = z.object({
  id: z.string().uuid().optional(),
  carrierId: z.string().uuid(),
  name: z.string().trim().min(2, "Enter the driver's name").max(120),
  phone: opt(40),
  unitNumber: opt(40),
  active: z.boolean(),
  notes: opt(2000),
});
export type CarrierDriverInput = z.infer<typeof carrierDriverSchema>;

const key = z.string().regex(/^[a-z0-9_]{1,40}$/);

/** Server-side: photos are already uploaded (storage paths) */
export const wrappingCorrectionSchema = z
  .object({
    carrierId: z.string().uuid(),
    jobId: z.string().uuid({ message: "Choose the job" }),
    carrierDriverId: z.string().uuid({ message: "Choose the carrier driver" }),
    items: z
      .string()
      .trim()
      .min(2, "Enter the item(s)")
      .max(300, "Keep it under 300 characters"),
    issues: z.array(key).min(1, "Pick what our crew got wrong").max(40),
    otherNote: z.string().trim().max(500).optional(),
    description: z
      .string()
      .trim()
      .min(3, "Describe what the driver fixed")
      .max(1000),
    photoPaths: z
      .array(z.string().min(1).max(300))
      .min(1, "Add at least 1 photo")
      .max(10, "Up to 10 photos"),
    correctedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date"),
  })
  .superRefine((d, ctx) => {
    if (d.issues.includes("other") && !d.otherNote)
      ctx.addIssue({
        code: "custom",
        path: ["otherNote"],
        message: "Describe the other problem",
      });
  });
