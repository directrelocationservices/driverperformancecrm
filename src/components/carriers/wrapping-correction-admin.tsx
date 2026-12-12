// File: src/components/carriers/wrapping-correction-admin.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/driver/form-bits";
import { setWrappingCorrectionDeletedAction } from "@/app/(admin)/admin/carrier-driver-actions";

const btn =
  "flex h-9 items-center gap-1.5 rounded-lg border bg-white px-3 text-sm font-semibold text-foreground transition hover:border-foreground/30";

/** Admin: delete / restore a wrapping corrected entry (and its linked report) */
export function WrappingCorrectionAdmin({
  id,
  deleted,
}: {
  id: string;
  deleted: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const run = (del: boolean) =>
    startTransition(async () => {
      setError(undefined);
      const res = await setWrappingCorrectionDeletedAction(id, del, reason);
      if (res.fieldErrors?.reason) setError(res.fieldErrors.reason);
      else if (res.error) setError(res.error);
      else {
        toast.success(
          del
            ? "Deleted, with its linked wrapping report."
            : "Restored, with its linked wrapping report.",
        );
        setOpen(false);
        setReason("");
        router.refresh();
      }
    });

  if (deleted)
    return (
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          className={btn}
          disabled={pending}
          onClick={() => run(false)}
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

  if (!open)
    return (
      <div className="mt-3 flex justify-end">
        <button type="button" className={btn} onClick={() => setOpen(true)}>
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>
    );

  return (
    <div className="mt-3 space-y-3 rounded-xl border-2 border-primary/30 bg-primary/[0.03] p-4">
      <FormError message={error} />
      <Field
        label="Reason for deleting"
        hint="The linked improper wrapping report is deleted too."
      >
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Logged twice"
          className="h-11 bg-white"
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-11 rounded-lg px-5 text-sm font-semibold text-muted-foreground hover:bg-muted"
        >
          Cancel
        </button>
        <Button
          type="button"
          variant="destructive"
          disabled={pending}
          onClick={() => run(true)}
          className="h-11 px-6 font-semibold"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}
        </Button>
      </div>
    </div>
  );
}
