// File: src/app/(admin)/admin/carriers/[id]/wrapping/new/page.tsx
// (NEW file)

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getCarrier,
  getCarrierDrivers,
  getPartnerJobsFor,
  getWrappingIssues,
} from "@/lib/data";
import { PageHeader } from "@/components/shared/page-header";
import { WrappingCorrectionForm } from "@/components/carriers/wrapping-correction-form";

export const metadata = { title: "Wrapping corrected" };

export default async function NewWrappingCorrectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ job?: string }>;
}) {
  await requireRole("admin");
  const carrier = await getCarrier((await params).id);
  if (!carrier) notFound();
  const [jobs, drivers, issues] = await Promise.all([
    getPartnerJobsFor(carrier.id),
    getCarrierDrivers({ carrierId: carrier.id }),
    getWrappingIssues(),
  ]);
  const { job } = await searchParams;
  const back = `/admin/carriers/${carrier.id}?tab=wrapping`;

  return (
    <div className="max-w-3xl">
      <Link
        href={back}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> {carrier.companyName}
      </Link>
      <PageHeader
        title="Wrapping corrected"
        description={`A ${carrier.companyName} driver fixed wrapping our crew got wrong at pickup. One entry updates both sides: a credit for their driver and an improper wrapping report against our lead driver.`}
      />
      <WrappingCorrectionForm
        carrierId={carrier.id}
        carrierName={carrier.companyName}
        jobs={jobs
          .filter((j) => j.carrierId === carrier.id)
          .map((j) => ({
            id: j.id,
            jobNumber: j.jobNumber,
            date: j.date,
            carrierDriverId: j.carrierDriverId,
          }))}
        drivers={drivers}
        issues={issues}
        initialJobId={job}
        cancelHref={back}
      />
    </div>
  );
}
