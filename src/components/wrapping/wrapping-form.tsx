// File: src/components/wrapping/wrapping-form.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  ChoiceGrid,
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
import {
  OTHER_WRAPPING_ISSUE,
  WRAPPING_FOUND_AT_LABELS,
  type JobLookup,
  type WrappingFoundAt,
  type WrappingIssue,
} from "@/types";

type ActionResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | void;

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Report an item that wasn't wrapped properly.
 * Admins (office / customer service) and delivery drivers. Needs signal for the photos.
 */
export function WrappingForm({
  as,
  issues,
  initialJob,
  drivers = [],
  searchAction,
  submitAction,
  cancelHref,
}: {
  as: "admin" | "driver";
  issues: WrappingIssue[];
  initialJob?: JobLookup | null;
  /** Admin: drivers it can be counted against */
  drivers?: { id: string; name: string }[];
  searchAction: (query: string) => Promise<JobLookup[]>;
  submitAction: (input: unknown) => Promise<ActionResult>;
  cancelHref: string;
}) {
  const [pending, startTransition] = useTransition();
  const [searching, startSearch] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();

  const [job, setJob] = useState<JobLookup | null>(initialJob ?? null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JobLookup[] | null>(null);

  const [items, setItems] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [otherNote, setOtherNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [foundOn, setFoundOn] = useState(todayLocal());
  const [foundAt, setFoundAt] = useState<WrappingFoundAt | "">(
    as === "driver" ? "delivery" : "",
  );
  const [driverId, setDriverId] = useState("");

  const allIssues = [...issues, OTHER_WRAPPING_ISSUE];
  const clear = (k: string) =>
    errors[k] && setErrors((e) => ({ ...e, [k]: "" }));

  const search = () =>
    startSearch(async () => {
      clear("jobId");
      if (query.trim().length < 3) {
        setErrors((e) => ({
          ...e,
          jobId: "Type at least 3 characters of the job number",
        }));
        return;
      }
      setResults(await searchAction(query.trim()));
    });

  const toggle = (k: string) => {
    setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
    clear("issues");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(undefined);

    const errs: Record<string, string> = {};
    if (!job) errs.jobId = "Find the job";
    if (items.trim().length < 2) errs.items = "Enter the item(s)";
    if (!picked.length) errs.issues = "Pick at least one problem";
    if (picked.includes("other") && !otherNote.trim())
      errs.otherNote = "Describe the other problem";
    if (!photos.length) errs.photos = "Add at least 1 photo";
    if (!foundOn) errs.foundOn = "Choose the date";
    if (!foundAt) errs.foundAt = "Choose where it was found";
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
        const res = await submitAction({
          jobId: job!.id,
          items: items.trim(),
          issues: picked,
          otherNote: picked.includes("other") ? otherNote.trim() : undefined,
          photoPaths,
          foundOn,
          foundAt,
          attributedDriverId: as === "admin" && driverId ? driverId : undefined,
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

      {/* Job */}
      <FormSection
        title="Job"
        description="Search by job number. It counts against the lead driver of that job."
      >
        {job ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border-2 border-primary/30 bg-primary/[0.03] p-4">
            <div className="min-w-0">
              <p className="text-lg font-bold">Job {job.jobNumber}</p>
              <p className="text-sm text-muted-foreground">
                {formatDate(job.date)} · {job.origin} → {job.destination}
              </p>
              <p className="mt-1 text-sm">
                Lead driver: <b>{job.leadDriverName}</b>
              </p>
            </div>
            {!initialJob && (
              <button
                type="button"
                onClick={() => {
                  setJob(null);
                  setResults(null);
                }}
                aria-label="Choose another job"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          <div>
            <Field label="Job number" htmlFor="w-job" error={errors.jobId}>
              <div className="flex gap-2">
                <Input
                  id="w-job"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      search();
                    }
                  }}
                  placeholder="e.g. 567556"
                  inputMode="search"
                  aria-invalid={!!errors.jobId}
                  className="h-12 flex-1 bg-white text-base"
                />
                <button
                  type="button"
                  onClick={search}
                  disabled={searching}
                  className="flex h-12 shrink-0 items-center gap-1.5 rounded-lg bg-secondary px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {searching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Find
                </button>
              </div>
            </Field>
            {results && (
              <div className="mt-3 space-y-2">
                {results.length === 0 && (
                  <p className="rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">
                    No job found with that number.
                    {as === "admin"
                      ? " Add the job first, then report it."
                      : " Ask the office to add the job."}
                  </p>
                )}
                {results.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => {
                      setJob(j);
                      clear("jobId");
                    }}
                    className="flex w-full flex-col items-start rounded-xl border bg-white p-3 text-left transition hover:border-primary/40"
                  >
                    <span className="font-semibold">Job {j.jobNumber}</span>
                    <span className="text-sm text-muted-foreground">
                      {formatDate(j.date)} · {j.origin} → {j.destination} · Lead
                      driver: {j.leadDriverName}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {as === "admin" && (
              <Link
                href="/admin/jobs/new"
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
              >
                <Plus className="h-4 w-4" /> Job not in the portal? Add it
              </Link>
            )}
          </div>
        )}
      </FormSection>

      {/* What was wrong */}
      <FormSection title="What wasn't wrapped properly">
        <Field label="Item(s)" htmlFor="w-items" error={errors.items}>
          <Input
            id="w-items"
            value={items}
            onChange={(e) => {
              setItems(e.target.value);
              clear("items");
            }}
            placeholder="e.g. Dining table, 4 chairs"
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
            htmlFor="w-other"
            error={errors.otherNote}
          >
            <textarea
              id="w-other"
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
      </FormSection>

      {/* Where and when */}
      <FormSection title="Where and when">
        <Field label="Where it was found" error={errors.foundAt}>
          <ChoiceGrid
            value={foundAt}
            onChange={(v) => {
              setFoundAt(v);
              clear("foundAt");
            }}
            options={(
              Object.keys(WRAPPING_FOUND_AT_LABELS) as WrappingFoundAt[]
            ).map((k) => ({ value: k, label: WRAPPING_FOUND_AT_LABELS[k] }))}
            className="sm:grid-cols-2"
            invalid={!!errors.foundAt}
            ariaLabel="Where it was found"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date found" htmlFor="w-date" error={errors.foundOn}>
            <Input
              id="w-date"
              type="date"
              value={foundOn}
              max={todayLocal()}
              onChange={(e) => {
                setFoundOn(e.target.value);
                clear("foundOn");
              }}
              className="h-12 bg-white text-base"
            />
          </Field>
          {as === "admin" && (
            <Field
              label="Counts against"
              hint="Leave as is to use the job's lead driver"
              error={errors.attributedDriverId}
            >
              <NativeSelect
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
              >
                <option value="">
                  {job
                    ? `Lead driver (${job.leadDriverName})`
                    : "The job's lead driver"}
                </option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
        </div>
      </FormSection>

      <FormActions cancelHref={cancelHref} pending={pending}>
        Submit report
      </FormActions>
    </form>
  );
}
