// File: src/components/wrapping/wrapping-issues-form.tsx
// (NEW file)

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/driver/form-bits";
import { SectionRow } from "@/components/shared/section-row";
import { saveWrappingIssuesAction } from "@/app/(admin)/admin/wrapping-actions";
import { DEFAULT_WRAPPING_ISSUES, type WrappingIssue } from "@/types";

/** New problems get a readable key from their name, e.g. "pads_missing" */
function withKeys(rows: WrappingIssue[]): WrappingIssue[] {
  const used = new Set(
    rows.filter((r) => !r.key.startsWith("tmp-")).map((r) => r.key),
  );
  return rows.map((r) => {
    if (!r.key.startsWith("tmp-")) return r;
    const base =
      r.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 34) || "problem";
    let key = base === "other" ? "other_issue" : base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    used.add(key);
    return { ...r, key };
  });
}

const iconBtn =
  "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30";

/** Admin → Settings: the wrapping problems admins and drivers pick from */
export function WrappingIssuesForm({ issues }: { issues: WrappingIssue[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [rows, setRows] = useState<WrappingIssue[]>(issues);

  const move = (i: number, by: number) =>
    setRows((r) => {
      const next = [...r];
      const [it] = next.splice(i, 1);
      next.splice(i + by, 0, it);
      return next;
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveWrappingIssuesAction(
        withKeys(
          rows
            .filter((r) => r.label.trim())
            .map((r) => ({ key: r.key, label: r.label.trim() })),
        ),
      );
      if (res.error) setError(res.error);
      else {
        toast.success("Wrapping problems saved.");
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={save} noValidate className="mt-8">
      <SectionRow
        title="Improper wrapping problems"
        description='The problems admins and drivers can tick on a wrapping report. "Other" (with a note) is always offered. Old reports keep their problems even if you remove one here.'
      >
        <FormError message={error} />
        <div className="mt-2 space-y-2">
          {rows.map((r, i) => (
            <div
              key={r.key}
              className="flex items-center gap-2 rounded-xl border bg-white p-3"
            >
              <span className="w-6 shrink-0 text-right text-sm font-semibold text-muted-foreground">
                {i + 1}.
              </span>
              <Input
                value={r.label}
                onChange={(e) =>
                  setRows((x) =>
                    x.map((y) =>
                      y.key === r.key ? { ...y, label: e.target.value } : y,
                    ),
                  )
                }
                placeholder="Problem, e.g. Tape directly on furniture"
                aria-label="Problem"
                className="h-11 min-w-0 flex-1 bg-white text-base"
              />
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move up"
                  className={iconBtn}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move down"
                  className={iconBtn}
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRows((x) => x.filter((y) => y.key !== r.key))
                  }
                  aria-label="Remove problem"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          <div className="flex items-center gap-2 rounded-xl border border-dashed bg-muted/40 p-3 text-sm text-muted-foreground">
            <span className="w-6 shrink-0" />
            Other (driver or admin writes a note) — always shown
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setRows((x) => [
                  ...x,
                  { key: `tmp-${crypto.randomUUID().slice(0, 8)}`, label: "" },
                ])
              }
              className="flex h-11 items-center gap-1.5 rounded-lg border border-dashed px-4 text-sm font-semibold text-foreground/80 hover:border-foreground/30"
            >
              <Plus className="h-4 w-4" /> Add problem
            </button>
            <button
              type="button"
              onClick={() => setRows(DEFAULT_WRAPPING_ISSUES)}
              className="flex h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-muted-foreground hover:bg-muted"
            >
              <RotateCcw className="h-4 w-4" /> Reset to the default list
            </button>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <Button
            type="submit"
            disabled={pending}
            className="h-11 px-8 font-semibold"
          >
            {pending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Save problems"
            )}
          </Button>
        </div>
      </SectionRow>
    </form>
  );
}
