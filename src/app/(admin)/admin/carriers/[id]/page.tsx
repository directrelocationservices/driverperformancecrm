// File: src/app/(admin)/admin/carriers/[id]/page.tsx
// (REPLACE the whole file)

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  FileText,
  Percent,
  Plus,
  Receipt,
  Truck,
  Hash,
  Mail,
  Phone,
  ShieldCheck,
  StickyNote,
  UserRound,
  Users,
} from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getCarrier,
  getCarrierClaims,
  getCarrierFileUrl,
  getCarrierLogins,
  getCarrierScores,
  getCarrierDrivers,
  getCarrierDriverStats,
  getUsers,
  getWrappingCorrections,
} from "@/lib/data";
import { insuranceStatus } from "@/lib/carriers";
import { formatCurrency, formatDate, formatPercent } from "@/lib/format";
import { resolveFilters, type FilterParams } from "@/lib/periods";
import { StatCard } from "@/components/shared/stat-card";
import { FilterBar } from "@/components/admin/filter-bar";
import { ClaimStatusPill } from "@/components/carriers/claim-status-pill";
import { CarrierLogins } from "@/components/carriers/carrier-logins";
import { Pill } from "@/components/shared/pill";
import { CarrierDialogButton } from "@/components/carriers/carrier-dialog";
import { InsurancePill } from "@/components/carriers/insurance-pill";
import { ParamPills } from "@/components/shared/param-pills";
import { CarrierDriversTable } from "@/components/carriers/carrier-drivers-table";
import { CarrierDriverDialogButton } from "@/components/carriers/carrier-driver-dialog";
import { WrappingCorrectionCard } from "@/components/carriers/wrapping-correction-card";
import { WrappingCorrectionAdmin } from "@/components/carriers/wrapping-correction-admin";

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ElementType;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <div className="mt-0.5 break-words font-medium">{children}</div>
      </div>
    </div>
  );
}

export default async function CarrierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<FilterParams & { tab?: string; deleted?: string }>;
}) {
  await requireRole("admin");
  const carrier = await getCarrier((await params).id);
  if (!carrier) notFound();
  const sp = await searchParams;
  const tab = sp.tab === "drivers" || sp.tab === "wrapping" ? sp.tab : "";
  const { range, label } = resolveFilters(sp);
  const showDeleted = sp.deleted === "1";
  const [fileUrl, claims, [score], logins, roster, stats, corrections, users] =
    await Promise.all([
      getCarrierFileUrl(carrier.insurancePath),
      getCarrierClaims({ carrierId: carrier.id }),
      getCarrierScores({ range, carrierId: carrier.id }),
      getCarrierLogins(carrier.id),
      getCarrierDrivers({ carrierId: carrier.id, includeInactive: true }),
      tab === "drivers"
        ? getCarrierDriverStats(carrier.id, range)
        : Promise.resolve(null),
      tab === "wrapping"
        ? getWrappingCorrections({
            carrierId: carrier.id,
            range,
            includeDeleted: showDeleted,
          })
        : Promise.resolve([]),
      tab === "wrapping" ? getUsers() : Promise.resolve([]),
    ]);
  const status = insuranceStatus(carrier.insuranceExpires);
  const driverName = new Map(roster.map((d) => [d.id, d.name]));
  const staffNames = Object.fromEntries(users.map((u) => [u.id, u.name]));

  return (
    <div className="space-y-5 sm:space-y-6">
      <Link
        href="/admin/carriers"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> All carriers
      </Link>

      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold sm:text-3xl">
              {carrier.companyName}
            </h1>
            {carrier.active ? (
              <Pill tone="success">Active</Pill>
            ) : (
              <Pill>Inactive</Pill>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <InsurancePill status={status} />
          </div>
        </div>
        <CarrierDialogButton carrier={carrier} />
      </div>

      <ParamPills
        param="tab"
        allLabel="Overview"
        options={[
          {
            value: "drivers",
            label: `Drivers (${roster.filter((d) => d.active).length})`,
          },
          { value: "wrapping", label: "Wrapping corrected" },
        ]}
      />

      {tab === "drivers" && stats && (
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
                <Users className="h-5 w-5 text-primary" /> Drivers
              </h2>
              <p className="text-sm text-muted-foreground">
                Best score first. Same starting score as DRS drivers, with the
                carrier driver points in Settings.
              </p>
            </div>
            <CarrierDriverDialogButton carrierId={carrier.id} />
          </div>
          <FilterBar showVerified={false} />
          <p className="-mt-3 mb-4 text-sm text-muted-foreground">
            Showing {label} · by job date
          </p>
          <CarrierDriversTable
            rows={stats.rows}
            unassigned={stats.unassigned}
            roster={roster}
            carrierId={carrier.id}
          />
        </section>
      )}

      {tab === "wrapping" && (
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
                <ShieldCheck className="h-5 w-5 text-green-600" /> Wrapping
                corrected
              </h2>
              <p className="text-sm text-muted-foreground">
                Wrapping our crew got wrong at pickup that this carrier&apos;s
                drivers fixed. Each one is a credit for the driver and an
                improper wrapping report against our crew.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={
                  showDeleted
                    ? `/admin/carriers/${carrier.id}?tab=wrapping`
                    : `/admin/carriers/${carrier.id}?tab=wrapping&deleted=1`
                }
                scroll={false}
                className="flex h-10 items-center rounded-lg border bg-white px-3 text-sm font-semibold hover:border-foreground/30"
              >
                {showDeleted ? "Hide deleted" : "Show deleted"}
              </Link>
              <Link
                href={`/admin/carriers/${carrier.id}/wrapping/new`}
                className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" /> Add wrapping corrected
              </Link>
            </div>
          </div>
          <FilterBar showVerified={false} />
          <p className="-mt-3 mb-4 text-sm text-muted-foreground">
            Showing {label} · by date corrected
          </p>
          {corrections.length === 0 ? (
            <p className="rounded-2xl border border-dashed bg-card px-4 py-10 text-center text-sm text-muted-foreground">
              No wrapping corrections in this period.
            </p>
          ) : (
            <div className="grid gap-3">
              {corrections.map((c) => (
                <WrappingCorrectionCard
                  key={c.id}
                  item={c}
                  driverName={driverName.get(c.carrierDriverId) ?? "Driver"}
                  names={staffNames}
                  jobHref={`/admin/jobs/${c.jobId}#wrapping`}
                >
                  <WrappingCorrectionAdmin id={c.id} deleted={!!c.deletedAt} />
                </WrappingCorrectionCard>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "" && (
        <>
          {/* Scorecard */}
          <section>
            <h2 className="mb-3 text-lg font-bold sm:text-xl">Scorecard</h2>
            <FilterBar showVerified={false} />
            <p className="-mt-3 mb-4 text-sm text-muted-foreground">
              Showing {label} · by job date
            </p>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <StatCard
                label="Partner jobs"
                value={score?.jobs ?? 0}
                icon={Truck}
                tone="primary"
              />
              <StatCard
                label="Claims"
                value={score?.claims ?? 0}
                hint={
                  score?.openClaims ? `${score.openClaims} open` : undefined
                }
                icon={AlertTriangle}
              />
              <StatCard
                label="Claim rate"
                value={score?.jobs ? formatPercent(score.claimRate) : "—"}
                hint="Jobs with a claim"
                icon={Percent}
              />
              <StatCard
                label="Net damage cost"
                value={formatCurrency(score?.netCost ?? 0)}
                hint="Paid minus charged back"
                icon={DollarSign}
              />
              <StatCard
                label="Claimed"
                value={formatCurrency(score?.claimed ?? 0)}
                icon={ClipboardList}
              />
              <StatCard
                label="Paid to customers"
                value={formatCurrency(score?.paid ?? 0)}
                icon={Receipt}
              />
              <StatCard
                label="Charged back"
                value={formatCurrency(score?.chargedBack ?? 0)}
                icon={DollarSign}
              />
              <StatCard
                label="Wrapping corrections made"
                value={score?.wrappingCorrections ?? 0}
                hint="Our crew's wrapping their drivers fixed"
                icon={ShieldCheck}
              />
            </div>
          </section>

          {/* Claims */}
          <section className="rounded-2xl border bg-card">
            <div className="flex flex-wrap items-center gap-2.5 border-b px-4 py-3.5 sm:px-5">
              <AlertTriangle className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold">Damage claims</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold">
                {claims.length}
              </span>
              <Link
                href={`/admin/carriers/${carrier.id}/claims/new`}
                className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border bg-white px-3 text-sm font-semibold transition hover:border-foreground/30"
              >
                <Plus className="h-4 w-4" /> Add claim
              </Link>
            </div>
            {claims.length === 0 ? (
              <p className="p-5 text-center text-sm text-muted-foreground">
                No claims. Add one when a partner delivery has damage.
              </p>
            ) : (
              <div className="divide-y">
                {claims.map((c) => (
                  <Link
                    key={c.id}
                    href={`/admin/carriers/claims/${c.id}`}
                    className="group flex items-center gap-3 px-4 py-3.5 hover:bg-muted/40 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        Job {c.jobNumber}
                        <span className="font-normal text-muted-foreground">
                          · {c.item}
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {c.jobDate ? formatDate(c.jobDate) : ""} · Claim{" "}
                        {formatCurrency(c.claimAmount)} · Paid{" "}
                        {formatCurrency(c.paidAmount)} · Charged back{" "}
                        {formatCurrency(c.chargedBackAmount)}
                      </p>
                    </div>
                    <ClaimStatusPill status={c.status} />
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="mb-4 text-lg font-bold">Company</h2>
              <div className="divide-y">
                <Row icon={Hash} label="USDOT">
                  {carrier.usdot || "—"}
                </Row>
                <Row icon={Hash} label="MC number">
                  {carrier.mcNumber || "—"}
                </Row>
                <Row icon={UserRound} label="Contact">
                  {carrier.contactName || "—"}
                </Row>
                <Row icon={Phone} label="Phone">
                  {carrier.contactPhone ? (
                    <a
                      href={`tel:${carrier.contactPhone}`}
                      className="text-primary hover:underline"
                    >
                      {carrier.contactPhone}
                    </a>
                  ) : (
                    "—"
                  )}
                </Row>
                <Row icon={Mail} label="Email">
                  {carrier.contactEmail ? (
                    <a
                      href={`mailto:${carrier.contactEmail}`}
                      className="text-primary hover:underline"
                    >
                      {carrier.contactEmail}
                    </a>
                  ) : (
                    "—"
                  )}
                </Row>
              </div>
            </section>

            <div className="space-y-5">
              <section className="rounded-2xl border bg-card p-5">
                <h2 className="mb-4 text-lg font-bold">Insurance</h2>
                <div className="divide-y">
                  <Row icon={ShieldCheck} label="Expires">
                    {carrier.insuranceExpires
                      ? formatDate(carrier.insuranceExpires)
                      : "—"}
                  </Row>
                  <Row icon={FileText} label="Certificate">
                    {fileUrl ? (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {carrier.insuranceFileName ?? "Open certificate"}
                      </a>
                    ) : (
                      "Not uploaded"
                    )}
                  </Row>
                </div>
                <p className="mt-4 text-sm text-muted-foreground">
                  Admins get an email 30 days before the insurance expires.
                </p>
              </section>

              <section className="rounded-2xl border bg-card p-5">
                <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
                  <StickyNote className="h-5 w-5 text-primary" /> Notes
                </h2>
                <p className="whitespace-pre-line text-[15px]">
                  {carrier.notes || (
                    <span className="text-muted-foreground">No notes.</span>
                  )}
                </p>
              </section>
            </div>
          </div>

          <CarrierLogins carrierId={carrier.id} logins={logins} />
        </>
      )}
    </div>
  );
}
