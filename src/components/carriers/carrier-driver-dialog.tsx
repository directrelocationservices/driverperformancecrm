// File: src/components/carriers/carrier-driver-dialog.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/shared/modal";
import {
  Field,
  FormError,
  Segmented,
  TEXTAREA_CLASS,
} from "@/components/driver/form-bits";
import { saveCarrierDriverAction } from "@/app/(admin)/admin/carrier-driver-actions";
import type { CarrierDriver } from "@/types";

const fromDriver = (d?: CarrierDriver) => ({
  name: d?.name ?? "",
  phone: d?.phone ?? "",
  unitNumber: d?.unitNumber ?? "",
  notes: d?.notes ?? "",
  active: d?.active ?? true,
});

/** Admin: add a driver to a carrier's roster, or edit / deactivate one */
export function CarrierDriverDialogButton({
  carrierId,
  driver,
}: {
  carrierId: string;
  driver?: CarrierDriver;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [v, setV] = useState(fromDriver(driver));

  const set = (k: keyof typeof v, value: string | boolean) => {
    setV((s) => ({ ...s, [k]: value }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: "" }));
  };
  const close = () => {
    setOpen(false);
    setErrors({});
    setFormError(undefined);
    setV(fromDriver(driver));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(undefined);
    startTransition(async () => {
      const res = await saveCarrierDriverAction({
        id: driver?.id,
        carrierId,
        ...v,
      });
      if (res.fieldErrors) setErrors(res.fieldErrors);
      else if (res.error) setFormError(res.error);
      else {
        toast.success(driver ? "Driver saved" : "Driver added");
        setOpen(false);
        if (!driver) setV(fromDriver());
        router.refresh();
      }
    });
  };

  return (
    <>
      {driver ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Edit ${driver.name}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Pencil className="h-4 w-4" />
        </button>
      ) : (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="h-10 px-4 font-semibold"
        >
          <Plus className="mr-1 h-4 w-4" /> Add driver
        </Button>
      )}

      <Modal
        open={open}
        onClose={close}
        title={driver ? "Edit carrier driver" : "Add carrier driver"}
        description="No login. Customer service picks this driver on jobs, damages and reviews."
      >
        <form onSubmit={save} className="space-y-5" noValidate>
          <FormError message={formError} />
          <Field label="Name" htmlFor="cd-name" error={errors.name}>
            <Input
              id="cd-name"
              value={v.name}
              onChange={(e) => set("name", e.target.value)}
              aria-invalid={!!errors.name}
              className="h-12 bg-white text-base"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Phone"
              htmlFor="cd-phone"
              optional
              error={errors.phone}
            >
              <Input
                id="cd-phone"
                type="tel"
                value={v.phone}
                onChange={(e) => set("phone", e.target.value)}
                className="h-12 bg-white text-base"
              />
            </Field>
            <Field
              label="Truck / unit number"
              htmlFor="cd-unit"
              optional
              error={errors.unitNumber}
            >
              <Input
                id="cd-unit"
                value={v.unitNumber}
                onChange={(e) => set("unitNumber", e.target.value)}
                className="h-12 bg-white text-base"
              />
            </Field>
          </div>
          <Field label="Notes" htmlFor="cd-notes" optional error={errors.notes}>
            <textarea
              id="cd-notes"
              rows={3}
              value={v.notes}
              onChange={(e) => set("notes", e.target.value)}
              className={TEXTAREA_CLASS}
            />
          </Field>
          <Field
            label="Status"
            hint="Inactive drivers stay in the history but can't be picked on new records."
          >
            <Segmented
              value={v.active ? "active" : "inactive"}
              onChange={(x) => set("active", x === "active")}
              options={[
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={close}
              className="h-12 rounded-lg px-6 font-semibold text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <Button
              type="submit"
              disabled={pending}
              className="h-12 px-8 font-semibold"
            >
              {pending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : driver ? (
                "Save driver"
              ) : (
                "Add driver"
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
