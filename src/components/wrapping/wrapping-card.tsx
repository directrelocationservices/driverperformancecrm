// File: src/components/wrapping/wrapping-card.tsx
// (NEW file)

import Link from "next/link";
import { Link2, MapPin, PackageX, User as UserIcon } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { PhotoThumb } from "@/components/shared/photo-thumb";
import { formatDate, formatDateTimeET } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  OTHER_WRAPPING_ISSUE,
  WRAPPING_FOUND_AT_LABELS,
  type WrappingIssue,
  type WrappingReport,
} from "@/types";

/** Readable name of an issue key (old keys removed from Settings still show) */
export function wrappingIssueLabel(key: string, issues: WrappingIssue[]) {
  if (key === OTHER_WRAPPING_ISSUE.key) return OTHER_WRAPPING_ISSUE.label;
  return (
    issues.find((i) => i.key === key)?.label ??
    key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
  );
}

/** One improper wrapping report */
export function WrappingCard({
  report: r,
  issues,
  names,
  damageLabel,
  jobHref,
  correctedBy,
  children,
}: {
  report: WrappingReport;
  issues: WrappingIssue[];
  names: Record<string, string>;
  /** Linked damage, e.g. "Dresser" */
  damageLabel?: string;
  /** Show the job number as a link */
  jobHref?: string;
  /** Created from a carrier's "Wrapping corrected" entry: that driver's name */
  correctedBy?: string;
  /** Admin tools and history */
  children?: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-4",
        r.deletedAt && "border-dashed opacity-60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {jobHref && r.jobNumber && (
            <Link
              href={jobHref}
              className="text-sm font-semibold text-primary hover:underline"
            >
              Job {r.jobNumber}
            </Link>
          )}
          <p className="flex items-center gap-1.5 font-semibold">
            <PackageX className="h-4 w-4 shrink-0 text-primary" /> {r.items}
          </p>
          <p className="text-sm text-muted-foreground">
            Found {formatDate(r.foundOn)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill>
            <MapPin className="h-3 w-3" /> {WRAPPING_FOUND_AT_LABELS[r.foundAt]}
          </Pill>
          {correctedBy && <Pill tone="success">Fixed by {correctedBy}</Pill>}
          {r.deletedAt && (
            <Pill tone="danger">
              Deleted {formatDate(r.deletedAt.slice(0, 10))}
            </Pill>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {r.issues.map((k) => (
          <Pill key={k} tone="danger">
            {wrappingIssueLabel(k, issues)}
          </Pill>
        ))}
      </div>
      {r.otherNote && (
        <p className="mt-2 text-sm">
          <span className="text-muted-foreground">Other: </span>
          {r.otherNote}
        </p>
      )}

      {r.photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {r.photos.map((src, i) => (
            <PhotoThumb
              key={src + i}
              src={src}
              alt={`${r.items} photo ${i + 1}`}
            />
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-1 rounded-lg bg-sky-50 px-3 py-2.5 text-sm text-sky-950 sm:grid-cols-2">
        <p className="flex items-center gap-1.5">
          <UserIcon className="h-3.5 w-3.5 text-sky-900/70" />
          <span className="text-sky-900/70">Counts against:</span>
          <b>{names[r.attributedDriverId] ?? "Driver"}</b>
        </p>
        <p>
          <span className="text-sky-900/70">Reported by: </span>
          {names[r.reportedBy ?? ""] ?? "Unknown"} ·{" "}
          {formatDateTimeET(r.createdAt)}
        </p>
        {r.damageId && (
          <p className="flex items-center gap-1.5 sm:col-span-2">
            <Link2 className="h-3.5 w-3.5 text-sky-900/70" />
            <span className="text-sky-900/70">Linked damage:</span>
            <b>{damageLabel ?? "Damage incident"}</b>
          </p>
        )}
      </div>

      {children}
    </article>
  );
}
