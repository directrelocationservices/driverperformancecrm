// File: src/components/wrapping/wrapping-admin.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Field, FormError, NativeSelect } from "@/components/driver/form-bits";
import {
  setWrappingDeletedAction,
  updateWrappingAction,
} from "@/app/(admin)/admin/wrapping-actions";
import type { WrappingReport } from "@/types";

const btn =
  "flex h-9 items-center gap-1.5 rounded-lg border bg-white px-3 text-sm font-semibold text-foreground transition hover:border-foreground/30";

/** Admin: change who it counts against, link a damage, delete / restore */
export function WrappingAdmin({
  report: r,
  drivers,
  damages,
}: {
  report: WrappingReport;
  drivers: { id: string; name: string }[];
  /** Damages on the same job */
  damages: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "edit" | "delete">("none");
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [driverId, setDriverId] = useState(r.attributedDriverId);
  const [damageId, setDamageId] = useState(r.damageId ?? "");
  const [reason, setReason] = useState("");

  const close = () => {
    setMode("none");
    setErrors({});
    setFormError(undefined);
    setDriverId(r.attributedDriverId);
    setDamageId(r.damageId ?? "");
    setReason("");
  };
  const done = (msg: string) => {
    toast.success(msg);
    close();
    router.refresh();
  };

  const save = () =>
    startTransition(async () => {
      setFormError(undefined);
      const res = await updateWrappingAction({
        id: r.id,
        attributedDriverId: driverId,
        damageId: damageId || null,
        reason,
      });
      if (res.fieldErrors) setErrors(res.fieldErrors);
      else if (res.error) setFormError(res.error);
      else done("Report updated. The change is kept in the history.");
    });

  const toggleDeleted = (deleted: boolean) =>
    startTransition(async () => {
      setFormError(undefined);
      const res = await setWrappingDeletedAction(r.id, deleted, reason);
      if (res.fieldErrors) setErrors(res.fieldErrors);
      else if (res.error) setFormError(res.error);
      else done(deleted ? "Report deleted." : "Report restored.");
    });

  if (r.deletedAt)
    return (
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          className={btn}
          disabled={pending}
          onClick={() => toggleDeleted(false)}
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RotateCcw className="h-4 w-4" />
          )}
          Restore
        </button>
      </div>
    );

  if (mode === "none")
    return (
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" className={btn} onClick={() => setMode("edit")}>
          <Pencil className="h-4 w-4" /> Attribution / damage link
        </button>
        <button type="button" className={btn} onClick={() => setMode("delete")}>
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>
    );

  return (
    <div className="mt-3 space-y-4 rounded-xl border-2 border-primary/30 bg-primary/[0.03] p-4">
      <FormError message={formError} />
      {mode === "edit" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Counts against" error={errors.attributedDriverId}>
            <NativeSelect
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Linked damage" hint="Damage incidents on this job">
            <NativeSelect
              value={damageId}
              onChange={(e) => setDamageId(e.target.value)}
            >
              <option value="">Not linked</option>
              {damages.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      )}
      <Field
        label={
          mode === "delete" ? "Reason for deleting" : "Reason for the change"
        }
        error={errors.reason}
      >
        <Input
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((x) => ({ ...x, reason: "" }));
          }}
          placeholder={
            mode === "delete"
              ? "e.g. Reported twice"
              : "e.g. Loaded by the second crew"
          }
          className="h-11 bg-white"
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={close}
          className="h-11 rounded-lg px-5 text-sm font-semibold text-muted-foreground hover:bg-muted"
        >
          Cancel
        </button>
        <Button
          type="button"
          disabled={pending}
          variant={mode === "delete" ? "destructive" : "default"}
          onClick={mode === "delete" ? () => toggleDeleted(true) : save}
          className="h-11 px-6 font-semibold"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : mode === "delete" ? (
            "Delete report"
          ) : (
            "Save"
          )}
        </Button>
      </div>
    </div>
  );
}
