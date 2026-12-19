// File: src/components/admin/office-offload-form.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Field,
  FormError,
  FormSection,
  NativeSelect,
  TEXTAREA_CLASS,
} from "@/components/driver/form-bits";
import { PhotoPicker } from "@/components/driver/photo-picker";
import {
  FormSlot,
  WHERE,
  type FormDef,
} from "@/components/driver/offload-form";
import { uploadJobDocument } from "@/lib/evidence/job-documents-upload";
import {
  MAX_OFFLOAD_PHOTOS,
  MIN_OFFLOAD_PHOTOS,
} from "@/lib/validation/driver";
import { createOfficeOffloadAction } from "@/app/(admin)/admin/offload-actions";
import { cn } from "@/lib/utils";
import { OFFLOAD_DESTINATION_LABELS, type OffloadDestination } from "@/types";

/** "2026-12-19T10:30" in the admin's own time zone */
export function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** A photo or PDF picked in the form (data URL) as a file to upload */
function dataUrlToFile(dataUrl: string, name: string) {
  const [head, body] = dataUrl.split(",", 2);
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg";
  const bytes = atob(body);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  const ext = mime === "application/pdf" ? "pdf" : "jpg";
  return new File([arr], `${name}.${ext}`, { type: mime });
}

/**
 * Admin enters an offload (office): same "where", photos and paperwork as the
 * driver app, but the location is typed and the date and time are entered.
 */
export function OfficeOffloadForm({
  jobId,
  carriers,
  forms,
  warehouseAddress,
}: {
  jobId: string;
  carriers: { id: string; name: string }[];
  forms: FormDef[];
  /** Company address from Settings, to fill in for "Our warehouse" */
  warehouseAddress?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();

  const [destination, setDestination] = useState<OffloadDestination | "">("");
  const [storageFacility, setStorageFacility] = useState("");
  const [storageAddress, setStorageAddress] = useState("");
  const [storageUnit, setStorageUnit] = useState("");
  const [carrierId, setCarrierId] = useState("");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  // The location we filled in last, so we only replace our own suggestion
  const [autoAddress, setAutoAddress] = useState("");
  const [offloadedAt, setOffloadedAt] = useState(() =>
    toLocalInput(new Date()),
  );
  const [photos, setPhotos] = useState<string[]>([]);
  const [pages, setPages] = useState<Record<string, string[]>>({});

  const clear = (k: string) =>
    errors[k] && setErrors((e) => ({ ...e, [k]: "" }));

  /** Fill the location from the "where" choice, unless the admin typed their own */
  const suggest = (next: string) => {
    if (!address.trim() || address === autoAddress) {
      setAddress(next);
      clear("address");
    }
    setAutoAddress(next);
  };

  const pickWhere = (value: OffloadDestination) => {
    setDestination(value);
    clear("destination");
    if (value === "warehouse")
      suggest(
        warehouseAddress
          ? `Our warehouse, ${warehouseAddress}`
          : "Our warehouse",
      );
    else if (value === "storage")
      suggest(
        [storageFacility, storageAddress, storageUnit && `Unit ${storageUnit}`]
          .filter(Boolean)
          .join(", "),
      );
    else if (value === "carrier")
      suggest(carriers.find((c) => c.id === carrierId)?.name ?? "");
    else suggest("");
  };

  const missing = forms.filter((f) => !pages[f.id]?.length);
  const missingRequired = missing.filter((f) => f.required);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(undefined);

    const errs: Record<string, string> = {};
    if (!destination) errs.destination = "Choose where it was offloaded";
    if (destination === "storage") {
      if (!storageFacility.trim())
        errs.storageFacility = "Facility name is required";
      if (!storageAddress.trim())
        errs.storageAddress = "Facility address is required";
      if (!storageUnit.trim()) errs.storageUnit = "Unit number is required";
    }
    if (destination === "carrier" && !carrierId)
      errs.carrierId = "Choose the carrier";
    if (destination === "other" && !note.trim())
      errs.note = "Say where it was offloaded";
    if (address.trim().length < 3)
      errs.address = "Enter where the goods were offloaded";
    if (!offloadedAt) errs.offloadedAt = "Choose the date and time";
    else if (new Date(offloadedAt).getTime() > Date.now() + 10 * 60 * 1000)
      errs.offloadedAt = "The offload time can't be in the future";
    if (photos.length < MIN_OFFLOAD_PHOTOS)
      errs.photos = `Add at least ${MIN_OFFLOAD_PHOTOS} photos`;
    if (Object.keys(errs).length) {
      setErrors(errs);
      setFormError("Please fix the highlighted fields.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    startTransition(async () => {
      try {
        const key = crypto.randomUUID().slice(0, 8);
        const photoPaths: string[] = [];
        for (const [i, p] of photos.entries())
          photoPaths.push(
            (
              await uploadJobDocument(
                jobId,
                dataUrlToFile(p, `office-${key}-${i + 1}`),
                "offload",
              )
            ).path,
          );
        const formPages: { formId: string; pages: string[] }[] = [];
        for (const f of forms) {
          const out: string[] = [];
          for (const [i, p] of (pages[f.id] ?? []).entries())
            out.push(
              (
                await uploadJobDocument(
                  jobId,
                  dataUrlToFile(p, `form-${key}-${i + 1}`),
                  "offload",
                )
              ).path,
            );
          formPages.push({ formId: f.id, pages: out });
        }

        const res = await createOfficeOffloadAction({
          jobId,
          destination,
          storageFacility,
          storageAddress,
          storageUnit,
          carrierId,
          note,
          address,
          offloadedAt: new Date(offloadedAt).toISOString(),
          photos: photoPaths,
          forms: formPages,
        });
        if (res.fieldErrors) {
          setErrors(res.fieldErrors);
          setFormError("Please fix the highlighted fields.");
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (res.error) setFormError(res.error);
        else {
          toast.success('Offload saved. It\'s tagged "Entered by office".');
          router.push(`/admin/jobs/${jobId}#offload`);
          router.refresh();
        }
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : "Upload failed. Please try again.",
        );
      }
    });
  }

  const input = "h-12 bg-white text-base";

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <Info className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          Entered by the office, so there&apos;s no GPS. Type the location and
          the date and time of the offload. It&apos;s tagged{" "}
          <b>Entered by office</b> with your name and kept in the history.
        </p>
      </div>

      <FormError message={formError} />

      <FormSection title="Where was it offloaded?">
        <Field label="Offloaded at" error={errors.destination}>
          <div className="grid gap-2 sm:grid-cols-2">
            {WHERE.map(({ value, icon: Icon }) => {
              const active = destination === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickWhere(value)}
                  className={cn(
                    "flex h-14 items-center gap-3 rounded-xl border px-4 text-left text-[15px] font-semibold transition active:scale-[0.99]",
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "bg-white hover:border-foreground/30",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 shrink-0",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  {OFFLOAD_DESTINATION_LABELS[value]}
                </button>
              );
            })}
          </div>
        </Field>

        {destination === "storage" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Facility name"
              htmlFor="storageFacility"
              error={errors.storageFacility}
            >
              <Input
                id="storageFacility"
                value={storageFacility}
                onChange={(e) => {
                  setStorageFacility(e.target.value);
                  clear("storageFacility");
                }}
                onBlur={() => pickWhere("storage")}
                placeholder="e.g. Public Storage"
                aria-invalid={!!errors.storageFacility}
                className={input}
              />
            </Field>
            <Field
              label="Unit number"
              htmlFor="storageUnit"
              error={errors.storageUnit}
            >
              <Input
                id="storageUnit"
                value={storageUnit}
                onChange={(e) => {
                  setStorageUnit(e.target.value);
                  clear("storageUnit");
                }}
                onBlur={() => pickWhere("storage")}
                placeholder="e.g. B-214"
                aria-invalid={!!errors.storageUnit}
                className={input}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Facility address"
                htmlFor="storageAddress"
                error={errors.storageAddress}
              >
                <Input
                  id="storageAddress"
                  value={storageAddress}
                  onChange={(e) => {
                    setStorageAddress(e.target.value);
                    clear("storageAddress");
                  }}
                  onBlur={() => pickWhere("storage")}
                  placeholder="Street, city, state"
                  aria-invalid={!!errors.storageAddress}
                  className={input}
                />
              </Field>
            </div>
          </div>
        )}

        {destination === "carrier" && (
          <Field
            label="Partner carrier"
            htmlFor="carrierId"
            error={errors.carrierId}
          >
            <NativeSelect
              id="carrierId"
              value={carrierId}
              onChange={(e) => {
                setCarrierId(e.target.value);
                clear("carrierId");
                suggest(
                  carriers.find((c) => c.id === e.target.value)?.name ?? "",
                );
              }}
              aria-invalid={!!errors.carrierId}
            >
              <option value="">Choose the carrier</option>
              {carriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        <Field
          label={destination === "other" ? "Where was it offloaded?" : "Note"}
          htmlFor="note"
          error={errors.note}
          optional={destination !== "other"}
        >
          <textarea
            id="note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              clear("note");
            }}
            placeholder={
              destination === "other"
                ? "Describe the place"
                : "Anything dispatch should know"
            }
            aria-invalid={!!errors.note}
            className={TEXTAREA_CLASS}
          />
        </Field>
      </FormSection>

      <FormSection
        title="Location and time"
        description="No GPS for office entries. The location fills in from your choice above; change it if needed."
      >
        <Field
          label="Location (address)"
          htmlFor="address"
          error={errors.address}
        >
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="address"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                clear("address");
              }}
              placeholder="Street, city, state"
              aria-invalid={!!errors.address}
              className={cn(input, "pl-10")}
            />
          </div>
        </Field>
        <Field
          label="Date and time of the offload"
          htmlFor="offloadedAt"
          hint="Your local time. You can correct it later."
          error={errors.offloadedAt}
          className="max-w-xs"
        >
          <Input
            id="offloadedAt"
            type="datetime-local"
            value={offloadedAt}
            max={toLocalInput(new Date())}
            onChange={(e) => {
              setOffloadedAt(e.target.value);
              clear("offloadedAt");
            }}
            aria-invalid={!!errors.offloadedAt}
            className={input}
          />
        </Field>
      </FormSection>

      <FormSection
        title="Photos of the offloaded goods"
        description={`At least ${MIN_OFFLOAD_PHOTOS} photos, up to ${MAX_OFFLOAD_PHOTOS}.`}
      >
        <Field label="Photos" error={errors.photos}>
          <PhotoPicker
            value={photos}
            onChange={(p) => {
              setPhotos(p);
              clear("photos");
            }}
            max={MAX_OFFLOAD_PHOTOS}
            invalid={!!errors.photos}
          />
        </Field>
      </FormSection>

      {forms.length > 0 && (
        <FormSection
          title="Paperwork"
          description="Same forms as the driver app. Photos or PDFs. Missing forms can be added later with Add paperwork."
        >
          {missing.length > 0 ? (
            <p
              className={cn(
                "flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-medium",
                missingRequired.length
                  ? "bg-red-50 text-red-700"
                  : "bg-amber-50 text-amber-800",
              )}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Missing: {missing.map((f) => f.name).join(", ")}
            </p>
          ) : (
            <p className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm font-medium text-green-800">
              <CheckCircle2 className="h-4 w-4" /> All forms added
            </p>
          )}
          <div className="space-y-3">
            {forms.map((f) => (
              <FormSlot
                key={f.id}
                form={f}
                pages={pages[f.id] ?? []}
                invalid={false}
                onChange={(p) => setPages((s) => ({ ...s, [f.id]: p }))}
              />
            ))}
          </div>
        </FormSection>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => router.push(`/admin/jobs/${jobId}#offload`)}
          className="h-12 rounded-lg px-6 font-semibold text-muted-foreground hover:bg-muted"
        >
          Cancel
        </button>
        <Button
          type="submit"
          disabled={pending}
          className="h-12 px-8 text-base font-semibold"
        >
          {pending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            "Save offload"
          )}
        </Button>
      </div>
    </form>
  );
}
