// File: src/components/carriers/wrapping-correction-form.tsx
// (NEW file)

"use client";

import { useMemo, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Field,
  FormError,
  FormSection,
  NativeSelect,
  TEXTAREA_CLASS,
} from "@/components/driver/form-bits";
import { FormActions } from "@/components/driver/form-actions";
import { PhotoPicker } from "@/components/driver/photo-picker";
import {
  OfflineUploadError,
  UploadRejectedError,
  uploadFleetPhoto,
} from "@/lib/evidence/upload";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createWrappingCorrectionAction } from "@/app/(admin)/admin/carrier-driver-actions";
import {
  OTHER_WRAPPING_ISSUE,
  type CarrierDriver,
  type WrappingIssue,
} from "@/types";

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type CorrectionJobOption = {
  id: string;
  jobNumber: string;
  date: string;
  carrierDriverId: string | null;
};

/**
 * Customer service: a carrier driver fixed wrapping our crew got wrong at pickup.
 * Saves the credit AND an improper wrapping report against our lead driver.
 */
export function WrappingCorrectionForm({
  carrierId,
  carrierName,
  jobs,
  drivers,
  issues,
  initialJobId,
  cancelHref,
}: {
  carrierId: string;
  carrierName: string;
  /** This carrier's partner jobs */
  jobs: CorrectionJobOption[];
  /** This carrier's active roster */
  drivers: CarrierDriver[];
  issues: WrappingIssue[];
  initialJobId?: string;
  cancelHref: string;
}) {
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();

  const initial = jobs.find((j) => j.id === initialJobId);
  const [jobNumber, setJobNumber] = useState(initial?.jobNumber ?? "");
  const [driverId, setDriverId] = useState(initial?.carrierDriverId ?? "");
  const [items, setItems] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [otherNote, setOtherNote] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [correctedOn, setCorrectedOn] = useState(todayLocal());

  const byNumber = useMemo(
    () => new Map(jobs.map((j) => [j.jobNumber.trim().toLowerCase(), j])),
    [jobs],
  );
  const job = byNumber.get(jobNumber.trim().toLowerCase());
  const allIssues = [...issues, OTHER_WRAPPING_ISSUE];
  const clear = (k: string) =>
    errors[k] && setErrors((e) => ({ ...e, [k]: "" }));

  const pickJob = (value: string) => {
    setJobNumber(value);
    clear("jobId");
    const j = byNumber.get(value.trim().toLowerCase());
    // Default to the carrier driver already set on the job
    if (j?.carrierDriverId && !driverId) setDriverId(j.carrierDriverId);
  };

  const toggle = (k: string) => {
    setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
    clear("issues");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(undefined);
    const errs: Record<string, string> = {};
    if (!job)
      errs.jobId = jobNumber.trim()
        ? "Not a partner job for this carrier"
        : "Enter the job number";
    if (!driverId) errs.carrierDriverId = "Choose the carrier driver";
    if (items.trim().length < 2) errs.items = "Enter the item(s)";
    if (!picked.length) errs.issues = "Pick what our crew got wrong";
    if (picked.includes("other") && !otherNote.trim())
      errs.otherNote = "Describe the other problem";
    if (description.trim().length < 3)
      errs.description = "Describe what the driver fixed";
    if (!photos.length) errs.photos = "Add at least 1 photo";
    if (!correctedOn) errs.correctedOn = "Choose the date";
    if (Object.keys(errs).length) {
      setErrors(errs);
      setFormError("Please fix the highlighted parts.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    startTransition(async () => {
      try {
        const key = crypto.randomUUID();
        const photoPaths: string[] = [];
        for (const [i, p] of photos.entries())
          photoPaths.push(
            await uploadFleetPhoto("wrapping", `${key}-${i + 1}`, p),
          );
        const res = await createWrappingCorrectionAction({
          carrierId,
          jobId: job!.id,
          carrierDriverId: driverId,
          items: items.trim(),
          issues: picked,
          otherNote: picked.includes("other") ? otherNote.trim() : undefined,
          description: description.trim(),
          photoPaths,
          correctedOn,
        });
        if (res?.fieldErrors) {
          setErrors(res.fieldErrors);
          setFormError("Please fix the highlighted parts.");
        } else if (res?.error) setFormError(res.error);
      } catch (err) {
        if (err instanceof OfflineUploadError)
          setFormError(
            "No signal. Photos need signal to upload. Try again soon.",
          );
        else if (err instanceof UploadRejectedError) setFormError(err.message);
        else throw err;
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={formError} />

      <FormSection
        title="Job and driver"
        description={`A partner job delivered by ${carrierName}.`}
      >
        <Field
          label="Job number"
          htmlFor="wc-job"
          error={errors.jobId}
          hint={
            job
              ? `${formatDate(job.date)}`
              : "Start typing; this carrier's partner jobs are suggested"
          }
        >
          <Input
            id="wc-job"
            list="wc-jobs"
            value={jobNumber}
            onChange={(e) => pickJob(e.target.value)}
            aria-invalid={!!errors.jobId}
            className="h-12 bg-white text-base"
          />
          <datalist id="wc-jobs">
            {jobs.map((j) => (
              <option key={j.id} value={j.jobNumber}>
                {formatDate(j.date)}
              </option>
            ))}
          </datalist>
        </Field>
        <Field
          label="Carrier driver who fixed it"
          htmlFor="wc-driver"
          error={errors.carrierDriverId}
          hint={
            drivers.length
              ? undefined
              : "Add this carrier's drivers on the Drivers tab first."
          }
        >
          <NativeSelect
            id="wc-driver"
            value={driverId}
            onChange={(e) => {
              setDriverId(e.target.value);
              clear("carrierDriverId");
            }}
            aria-invalid={!!errors.carrierDriverId}
          >
            <option value="">Choose the driver</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.unitNumber ? ` · ${d.unitNumber}` : ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </FormSection>

      <FormSection
        title="What our crew got wrong"
        description="This also adds an improper wrapping report against the lead driver who loaded the job."
      >
        <Field label="Item(s)" htmlFor="wc-items" error={errors.items}>
          <Input
            id="wc-items"
            value={items}
            onChange={(e) => {
              setItems(e.target.value);
              clear("items");
            }}
            placeholder="e.g. Dresser, dining chairs"
            aria-invalid={!!errors.items}
            className="h-12 bg-white text-base"
          />
        </Field>
        <Field
          label="What was wrong (select all that apply)"
          error={errors.issues}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {allIssues.map((i) => {
              const on = picked.includes(i.key);
              return (
                <button
                  key={i.key}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(i.key)}
                  className={cn(
                    "flex min-h-12 items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[15px] font-medium transition",
                    on
                      ? "border-secondary bg-secondary text-white"
                      : "bg-white hover:border-foreground/30",
                    errors.issues && !on && "border-destructive/60",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                      on
                        ? "border-white bg-white text-secondary"
                        : "border-foreground/30",
                    )}
                  >
                    {on && <Check className="h-3.5 w-3.5" />}
                  </span>
                  {i.label}
                </button>
              );
            })}
          </div>
        </Field>
        {picked.includes("other") && (
          <Field
            label="Other problem"
            htmlFor="wc-other"
            error={errors.otherNote}
          >
            <textarea
              id="wc-other"
              value={otherNote}
              onChange={(e) => {
                setOtherNote(e.target.value);
                clear("otherNote");
              }}
              aria-invalid={!!errors.otherNote}
              className={TEXTAREA_CLASS}
            />
          </Field>
        )}
      </FormSection>

      <FormSection title="What the carrier driver fixed">
        <Field
          label="Short description"
          htmlFor="wc-desc"
          error={errors.description}
        >
          <textarea
            id="wc-desc"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              clear("description");
            }}
            placeholder="e.g. Re-padded the dresser and covered the legs"
            aria-invalid={!!errors.description}
            className={TEXTAREA_CLASS}
          />
        </Field>
        <Field label="Photos" hint="At least 1, up to 10" error={errors.photos}>
          <PhotoPicker
            value={photos}
            onChange={(p) => {
              setPhotos(p);
              clear("photos");
            }}
            max={10}
            invalid={!!errors.photos}
          />
        </Field>
        <Field
          label="Date corrected"
          htmlFor="wc-date"
          error={errors.correctedOn}
          className="max-w-xs"
        >
          <Input
            id="wc-date"
            type="date"
            value={correctedOn}
            max={todayLocal()}
            onChange={(e) => {
              setCorrectedOn(e.target.value);
              clear("correctedOn");
            }}
            className="h-12 bg-white text-base"
          />
        </Field>
      </FormSection>

      <FormActions cancelHref={cancelHref} pending={pending}>
        Save wrapping corrected
      </FormActions>
    </form>
  );
}
