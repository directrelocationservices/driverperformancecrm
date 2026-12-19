// File: src/app/(admin)/admin/jobs/[id]/offload/new/page.tsx
// (NEW file)

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getCarrierChoices,
  getJob,
  getOffloadForms,
  getSettings,
} from "@/lib/data";
import { PageHeader } from "@/components/shared/page-header";
import { OfficeOffloadForm } from "@/components/admin/office-offload-form";

export const metadata = { title: "Add offload" };

/** Admin enters an offload: jobs added by the office, or when the driver didn't do it in the app */
export default async function AdminOffloadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("admin");
  const { id } = await params;
  const job = /^[0-9a-f-]{36}$/i.test(id) ? await getJob(id) : null;
  if (!job) notFound();
  const [carriers, forms, settings] = await Promise.all([
    getCarrierChoices(),
    getOffloadForms(),
    getSettings(),
  ]);

  return (
    <div className="max-w-3xl">
      <Link
        href={`/admin/jobs/${job.id}#offload`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Job {job.jobNumber}
      </Link>
      <PageHeader
        title="Add offload"
        description="Where this job's goods were offloaded. Use it for jobs added by the office, or when the driver didn't do it in the app."
      />
      <OfficeOffloadForm
        jobId={job.id}
        carriers={carriers.map((c) => ({ id: c.id, name: c.name }))}
        forms={forms.map((f) => ({
          id: f.id,
          name: f.name,
          required: f.required,
        }))}
        warehouseAddress={settings.company.address || undefined}
      />
    </div>
  );
}
