// File: src/app/(admin)/admin/reports/damages/route.ts
// (NEW file)

import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getDamageExport } from "@/lib/data";
import { toCsv } from "@/lib/csv";
import { exportFileName, readExportFilters } from "@/lib/export-filters";

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user || user.role !== "admin")
    return new NextResponse("Unauthorized", { status: 401 });

  const f = readExportFilters(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await getDamageExport(f);
  const csv = toCsv(
    [
      "Job number",
      "Job date",
      "Damage date",
      "Reported on",
      "Item",
      "Description",
      "Estimated cost",
      "Claim filed",
      "Source",
      "Attributed to",
      "DRS driver",
      "Carrier",
      "Carrier driver",
      "Wrapping corrected",
    ],
    rows.map((r) => [
      r.jobNumber,
      r.jobDate,
      r.damageDate,
      r.reportedOn,
      r.item,
      r.description,
      r.estimatedCost,
      r.claimFiled,
      r.source,
      r.attributedTo,
      r.drsDriver,
      r.carrier,
      r.carrierDriver,
      r.wrappingCorrected,
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName("damages", f)}"`,
    },
  });
}
