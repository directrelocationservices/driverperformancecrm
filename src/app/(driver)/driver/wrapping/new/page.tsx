// File: src/app/(driver)/driver/wrapping/new/page.tsx
// (NEW file)

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getWrappingIssues } from "@/lib/data";
import { PageHeader } from "@/components/shared/page-header";
import { DriverFormLayout } from "@/components/driver/form-layout";
import { WrappingForm } from "@/components/wrapping/wrapping-form";
import {
  driverCreateWrappingAction,
  driverFindJobsAction,
} from "@/app/(driver)/driver/wrapping-actions";

export const metadata = { title: "Report improper wrapping" };

export default async function DriverNewWrappingPage() {
  await requireRole("driver");
  const issues = await getWrappingIssues();

  return (
    <div>
      <Link
        href="/driver/wrapping"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Wrapping reports
      </Link>
      <PageHeader
        title="Report improper wrapping"
        description="Found an item that wasn't wrapped properly? Report it here."
      />
      <DriverFormLayout
        tips={[
          "Search the job number from the paperwork. You can report on any crew's job.",
          "Take clear photos that show the problem: tape on the item, bare legs, missing pads.",
          "It counts against the lead driver who loaded the job, not you.",
        ]}
      >
        <WrappingForm
          as="driver"
          issues={issues}
          searchAction={driverFindJobsAction}
          submitAction={driverCreateWrappingAction}
          cancelHref="/driver/wrapping"
        />
      </DriverFormLayout>
    </div>
  );
}
