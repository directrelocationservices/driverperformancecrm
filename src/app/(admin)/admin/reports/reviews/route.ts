// File: src/app/(admin)/admin/reports/reviews/route.ts
// (NEW file)

import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getReviewExport } from "@/lib/data";
import { toCsv } from "@/lib/csv";
import { exportFileName, readExportFilters } from "@/lib/export-filters";

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user || user.role !== "admin")
    return new NextResponse("Unauthorized", { status: 401 });

  const f = readExportFilters(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await getReviewExport(f);
  const csv = toCsv(
    [
      "Job number",
      "Job date",
      "Review date",
      "Platform",
      "Stars",
      "Rating",
      "Driver named",
      "DRS driver",
      "Sales rep",
      "Counts for driver",
      "Carrier",
      "Carrier driver",
      "Wrapping corrected",
      "Verified",
      "Link",
    ],
    rows.map((r) => [
      r.jobNumber,
      r.jobDate,
      r.reviewDate,
      r.platform,
      r.stars,
      r.rating,
      r.driverNamed,
      r.drsDriver,
      r.salesRep,
      r.countsForDriver,
      r.carrier,
      r.carrierDriver,
      r.wrappingCorrected,
      r.verified,
      r.link,
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName("reviews", f)}"`,
    },
  });
}
