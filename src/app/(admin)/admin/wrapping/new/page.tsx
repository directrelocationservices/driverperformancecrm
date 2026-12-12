// File: src/app/(admin)/admin/wrapping/new/page.tsx
// (NEW file)

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getDrivers, getJobLookup, getWrappingIssues } from "@/lib/data";
import { PageHeader } from "@/components/shared/page-header";
import { WrappingForm } from "@/components/wrapping/wrapping-form";
import {
  adminCreateWrappingAction,
  adminFindJobsAction,
} from "@/app/(admin)/admin/wrapping-actions";

export const metadata = { title: "Report improper wrapping" };

export default async function AdminNewWrappingPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>;
}) {
  await requireRole("admin");
  const { job: jobId } = await searchParams;
  const [issues, drivers, job] = await Promise.all([
    getWrappingIssues(),
    getDrivers(true),
    jobId ? getJobLookup(jobId) : Promise.resolve(null),
  ]);
  const back = job ? `/admin/jobs/${job.id}#wrapping` : "/admin/wrapping";

  return (
    <div className="max-w-3xl">
      <Link
        href={back}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />{" "}
        {job ? `Job ${job.jobNumber}` : "Improper wrapping"}
      </Link>
      <PageHeader
        title="Report improper wrapping"
        description="Counts against the lead driver of the job by default. You can change it below."
      />
      <WrappingForm
        as="admin"
        issues={issues}
        initialJob={job}
        drivers={drivers
          .filter((d) => d.active || d.id === job?.leadDriverId)
          .map((d) => ({ id: d.id, name: d.name }))}
        searchAction={adminFindJobsAction}
        submitAction={adminCreateWrappingAction}
        cancelHref={back}
      />
    </div>
  );
}
