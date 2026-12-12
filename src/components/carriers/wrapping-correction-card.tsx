// File: src/components/carriers/wrapping-correction-card.tsx
// (NEW file)

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { PhotoThumb } from "@/components/shared/photo-thumb";
import { formatDate, formatDateTimeET } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { WrappingCorrection } from "@/types";

/** A carrier driver fixed our crew's wrapping (a credit for them) */
export function WrappingCorrectionCard({
  item: c,
  driverName,
  names,
  jobHref,
  children,
}: {
  item: WrappingCorrection;
  driverName: string;
  /** Staff names (admins only) */
  names?: Record<string, string>;
  jobHref?: string;
  children?: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-4",
        c.deletedAt && "border-dashed opacity-60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {c.jobNumber &&
            (jobHref ? (
              <Link
                href={jobHref}
                className="text-sm font-semibold text-primary hover:underline"
              >
                Job {c.jobNumber}
              </Link>
            ) : (
              <p className="text-sm font-semibold">Job {c.jobNumber}</p>
            ))}
          <p className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-green-600" />
            {driverName} fixed: {c.items}
          </p>
          <p className="text-sm text-muted-foreground">
            Corrected {formatDate(c.correctedOn)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone="success">Wrapping corrected</Pill>
          {c.deletedAt && (
            <Pill tone="danger">
              Deleted {formatDate(c.deletedAt.slice(0, 10))}
            </Pill>
          )}
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line text-[15px]">{c.description}</p>
      {c.photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {c.photos.map((src, i) => (
            <PhotoThumb
              key={src + i}
              src={src}
              alt={`${c.items} photo ${i + 1}`}
            />
          ))}
        </div>
      )}
      {names && (
        <p className="mt-3 text-xs text-muted-foreground">
          Logged by {names[c.createdBy ?? ""] ?? "admin"} ·{" "}
          {formatDateTimeET(c.createdAt)} · Also counted as an improper wrapping
          report against our crew
        </p>
      )}
      {children}
    </article>
  );
}
