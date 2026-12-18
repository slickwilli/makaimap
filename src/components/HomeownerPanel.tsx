import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  FileText,
  Info,
  Link2,
  MapPin,
  Navigation,
  ShieldAlert,
  Sparkles,
  Users,
  Waves,
  XCircle,
} from 'lucide-react';
import { evaluateFinancialAid } from '../engines/financialAid';
import type {
  CesspoolRecord,
  ClusterZone,
  HouseholdProfile,
  ParcelFeasibility,
} from '../types/cesspool';

interface AddressBanner {
  status: 'matched' | 'not_mapped' | 'outside_regions';
  address: string;
  message: string;
  nearestCesspool?: CesspoolRecord | null;
  nearestDistanceM?: number;
}

interface HomeownerPanelProps {
  regionName: string;
  county: string;
  totalCesspools: number;
  cesspool: CesspoolRecord | null;
  resolvedAddress: string | null;
  feasibility: ParcelFeasibility | null;
  cluster: ClusterZone | null;
  household: HouseholdProfile;
  onChangeHousehold: (next: HouseholdProfile) => void;
  featuredLots: { label: string; tag: string; cesspool: CesspoolRecord }[];
  addressBanner: AddressBanner | null;
  onDismissBanner: () => void;
  onSelectCesspool: (cp: CesspoolRecord) => void;
  onInspectClusterInPlanner: (cluster: ClusterZone) => void;
  onCopyShareLink: () => void;
  onOpenBrief: () => void;
}

export function HomeownerPanel({
  regionName,
  county,
  totalCesspools,
  cesspool,
  resolvedAddress,
  feasibility,
  cluster,
  household,
  onChangeHousehold,
  featuredLots,
  addressBanner,
  onDismissBanner,
  onSelectCesspool,
  onInspectClusterInPlanner,
  onCopyShareLink,
  onOpenBrief,
}: HomeownerPanelProps) {
  const [linkCopied, setLinkCopied] = useState(false);

  const handleCopyLink = () => {
    onCopyShareLink();
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1800);
  };

  const bannerBlock = addressBanner && (
    <div
      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
        addressBanner.status === 'matched'
          ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
          : 'border-amber-500/40 bg-amber-950/25 text-amber-100'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 font-semibold">
          <Navigation className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{addressBanner.address}</span>
        </div>
        <button
          type="button"
          onClick={onDismissBanner}
          className="text-[10px] opacity-70 hover:opacity-100 cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <p className="text-[11px] opacity-90 leading-relaxed">{addressBanner.message}</p>
      {addressBanner.status === 'not_mapped' && addressBanner.nearestCesspool && (
        <button
          type="button"
          onClick={() => onSelectCesspool(addressBanner.nearestCesspool!)}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30 cursor-pointer"
        >
          Inspect nearest cesspool ({addressBanner.nearestDistanceM} m away)
          <ArrowRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );

  if (!cesspool || !feasibility) {
    return (
      <div className="flex h-full flex-col justify-between p-5 space-y-5 overflow-y-auto custom-scroll">
        <div className="space-y-4">
          {bannerBlock}
          <div className="rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/12 via-slate-900/80 to-cyan-500/5 p-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-400/15 px-2.5 py-1 text-[11px] font-semibold text-teal-200 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Act 125 Homeowner Conversion Copilot
            </div>
            <h2 className="font-display text-2xl text-white leading-snug">
              Type your street address to see what fits your lot, what 2026 aid you qualify for, and neighbor cluster savings.
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
              Search any Hawaiʻi street address or TMK above, or click any of the{' '}
              <strong>{totalCesspools.toLocaleString()} mapped cesspools</strong> in{' '}
              <strong>{regionName}</strong> for an instant HAR 11-62 preliminary site check.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
              Explore Real {regionName} Examples
            </div>
            {featuredLots.map((item) => (
              <button
                key={item.cesspool.id}
                type="button"
                onClick={() => onSelectCesspool(item.cesspool)}
                className="group flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-left transition-all hover:border-teal-400/50 hover:bg-slate-800/80 cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-100 group-hover:text-teal-200">
                      {item.label}
                    </span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-teal-300 ring-1 ring-slate-700">
                      {item.tag}
                    </span>
                  </div>
                  <div className="mt-1 font-mono-code text-[11px] text-slate-400 truncate">
                    {item.cesspool.streetAddress
                      ? `${item.cesspool.streetAddress} · `
                      : ''}
                    TMK {item.cesspool.tmkFormatted} ·{' '}
                    {item.cesspool.lotAreaSqFt
                      ? `${item.cesspool.lotAreaSqFt.toLocaleString()} sf`
                      : 'Lot N/A'}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-teal-300 group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-3.5 text-[11px] text-slate-400 leading-relaxed space-y-1.5">
          <div>
            <strong className="text-slate-200">Free, non-commercial civic project:</strong> No ads, no accounts, no contractor lead-gen, and no tracking of individual parcel lookups.
          </div>
          <div>
            Built on public State &amp; County GIS data so homeowners, civil engineers, and local agencies can look at the same numbers together.
          </div>
        </div>
      </div>
    );
  }

  const aid = evaluateFinancialAid(
    cesspool,
    household,
    feasibility.recommendedIndividual.costMid,
    Boolean(cluster),
    county
  );

  const prioBadge =
    cesspool.priorityLevel === 1
      ? { label: 'Priority 1 · High Risk', cls: 'bg-rose-500/20 text-rose-200 ring-rose-400/40' }
      : cesspool.priorityLevel === 2
        ? { label: 'Priority 2 · Medium Risk', cls: 'bg-amber-500/20 text-amber-200 ring-amber-400/40' }
        : { label: 'Priority 3 · Lower Risk', cls: 'bg-sky-500/20 text-sky-200 ring-sky-400/40' };

  const displayAddress = cesspool.streetAddress || resolvedAddress;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
        {bannerBlock}
        {/* Parcel Identity Header */}
        <div className="rounded-2xl border border-slate-700/80 bg-[#0b1a24] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-teal-300 font-medium">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {cesspool.ahupuaa} Ahupuaʻa · {cesspool.moku}
                </span>
              </div>
              {displayAddress && (
                <div className="mt-0.5 text-base font-bold text-white leading-snug truncate">
                  {displayAddress}
                </div>
              )}
              <h2
                className={`font-mono-code font-semibold ${
                  displayAddress ? 'text-xs text-slate-300 mt-0.5' : 'mt-0.5 text-lg text-white'
                }`}
              >
                TMK {cesspool.tmkFormatted}
              </h2>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${prioBadge.cls}`}
              >
                {prioBadge.label}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/90 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-teal-400/50 hover:text-teal-200 cursor-pointer"
                title="Copy shareable link to this parcel"
              >
                {linkCopied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Link2 className="h-3 w-3" />
                    Share Link
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Regulatory Metadata Pills (Zoning, UIC, FEMA Flood) */}
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            {cesspool.zoningCode && (
              <span className="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono-code text-slate-200 ring-1 ring-slate-700">
                Zoning: {cesspool.zoningCode}
              </span>
            )}
            <span
              className={`rounded-md px-2 py-0.5 font-medium ring-1 ${
                cesspool.aboveUicLine
                  ? 'bg-amber-500/15 text-amber-200 ring-amber-500/30'
                  : 'bg-slate-800/90 text-slate-300 ring-slate-700'
              }`}
            >
              {cesspool.aboveUicLine ? 'Above UIC Aquifer Line' : 'Below UIC Line'}
            </span>
            {cesspool.floodZone && (
              <span
                className={`rounded-md px-2 py-0.5 font-medium ring-1 ${
                  cesspool.inSfha
                    ? 'bg-rose-500/15 text-rose-200 ring-rose-500/30'
                    : 'bg-slate-800/90 text-slate-300 ring-slate-700'
                }`}
              >
                FEMA Zone {cesspool.floodZone}
              </span>
            )}
            {cesspool.inSma && (
              <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-medium text-cyan-200 ring-1 ring-cyan-500/30">
                Coastal SMA
              </span>
            )}
          </div>

          {/* Core Site Vitals */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/90 px-2 py-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Lot Area</div>
              <div className="font-mono-code text-xs font-semibold text-slate-100 mt-0.5">
                {cesspool.lotAreaSqFt ? `${cesspool.lotAreaSqFt.toLocaleString()} sf` : 'N/A'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/90 px-2 py-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Water Table</div>
              <div className="font-mono-code text-xs font-semibold text-slate-100 mt-0.5">
                {cesspool.depthToWaterM != null
                  ? `${(cesspool.depthToWaterM * 3.28084).toFixed(1)} ft`
                  : 'N/A'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/90 px-2 py-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Coast Dist</div>
              <div className="font-mono-code text-xs font-semibold text-slate-100 mt-0.5">
                {cesspool.distCoastM != null
                  ? cesspool.distCoastM < 305
                    ? `${Math.round(cesspool.distCoastM * 3.28084)} ft`
                    : `${(cesspool.distCoastM / 1000).toFixed(2)} km`
                  : 'N/A'}
              </div>
            </div>
            <div className="rounded-xl bg-purple-950/35 px-2 py-2 ring-1 ring-purple-500/30">
              <div className="text-[10px] text-purple-200">
                {cesspool.nearestSewerMainM != null ? 'Sewer Main' : 'Nearest WWTP'}
              </div>
              <div className="font-mono-code text-xs font-semibold text-purple-100 mt-0.5">
                {cesspool.nearestSewerMainM != null
                  ? cesspool.nearestSewerMainM < 305
                    ? `${Math.round(cesspool.nearestSewerMainM * 3.28084)} ft`
                    : `${(cesspool.nearestSewerMainM / 1000).toFixed(2)} km`
                  : cesspool.nearestWwtpM != null
                    ? `${(cesspool.nearestWwtpM / 1000).toFixed(1)} km`
                    : 'N/A'}
              </div>
            </div>
          </div>

          {/* Reef Impact & qPublic Link */}
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-300 border-t border-slate-800">
            <div className="flex items-center gap-1.5">
              <Waves className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                Est. <strong>{cesspool.effluentGpd} gpd</strong> ·{' '}
                <strong>{feasibility.annualNitrogenKg} kg N/yr</strong>
              </span>
            </div>
            {cesspool.qpubLink && (
              <a
                href={cesspool.qpubLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 underline underline-offset-2"
              >
                qPublic Tax Record
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Neighbor Cluster Opportunity Callout */}
        {cluster && (
          <div className="rounded-2xl border border-teal-400/40 bg-gradient-to-br from-teal-500/15 to-cyan-500/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-200">
                <Users className="h-4 w-4 text-teal-300" />
                <span>Neighbor Cluster Opportunity: {cluster.name}</span>
              </div>
              <span className="rounded-full bg-teal-400/20 px-2 py-0.5 text-[10px] font-bold text-teal-200">
                {cluster.savingsPct > 0 ? `Save ~${cluster.savingsPct}%` : `${cluster.parcelCount} Homes`}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-200">
              You sit inside a group of <strong>{cluster.parcelCount} nearby cesspools</strong> ({cluster.priority1Count} Priority 1).
              A shared {cluster.strategy === 'sewer_extension' ? 'sewer lateral extension' : 'cluster wastewater plant'} is estimated at{' '}
              <strong className="text-teal-200">${cluster.costPerParcelCluster.toLocaleString()}/home</strong> vs.{' '}
              <strong>${cluster.costPerParcelIndividual.toLocaleString()}</strong> individually.
            </p>
            <button
              type="button"
              onClick={() => onInspectClusterInPlanner(cluster)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-400/20 px-2.5 py-1 text-[11px] font-semibold text-teal-100 hover:bg-teal-400/30 transition-colors cursor-pointer"
            >
              Inspect cluster engineering &amp; pipe network
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* HAR 11-62 Site Screening Checklist */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              HAR 11-62 Preliminary GIS Checks
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                feasibility.overallDifficulty === 'severe'
                  ? 'bg-rose-500/20 text-rose-300'
                  : feasibility.overallDifficulty === 'constrained'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-teal-500/20 text-teal-200'
              }`}
            >
              {feasibility.overallDifficulty} site
            </span>
          </div>
          <p className="px-0.5 text-[10px] text-slate-400">
            GIS proxy screen only — &ldquo;No GIS flag&rdquo; is not a DOH permit approval; confirm site conditions with a licensed civil engineer.
          </p>

          <div className="space-y-1.5">
            {feasibility.checks.map((ck) => (
              <div
                key={ck.id}
                className="rounded-xl border border-slate-800/90 bg-slate-900/65 p-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {ck.status === 'no_gis_flag' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" />
                    ) : ck.status === 'verify' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    )}
                    <div>
                      <div className="font-medium text-slate-100">{ck.label}</div>
                      <div className="text-[10px] text-slate-400">{ck.citation}</div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                        ck.status === 'no_gis_flag'
                          ? 'bg-teal-500/15 text-teal-200 ring-1 ring-teal-400/25'
                          : ck.status === 'verify'
                            ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25'
                            : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/25'
                      }`}
                    >
                      {ck.status === 'no_gis_flag'
                        ? 'No GIS Flag'
                        : ck.status === 'verify'
                          ? 'Verify'
                          : 'GIS Blocker'}
                    </span>
                    <span className="font-mono-code text-[11px] text-slate-200">
                      {ck.measuredValue}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 pl-6 text-[11px] leading-relaxed text-slate-400">
                  {ck.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Legal System Comparison */}
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 px-0.5">
            Conversion System Options (2026 Hawaiʻi Benchmarks)
          </h3>
          {feasibility.noFeasibleStandalone && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
              <strong className="text-amber-300">No Feasible Standalone Onsite Option (GIS Screen):</strong>{' '}
              Lot area (&lt;4,000 sq ft) or 2030 sea-level rise exposure flags all individual onsite systems infeasible. Shared neighborhood cluster or county sewer connection is the primary path to investigate.
            </div>
          )}
          <div className="space-y-2">
            {feasibility.options.map((opt) => {
              const isRec =
                !feasibility.noFeasibleStandalone &&
                opt.type === feasibility.recommendedIndividual.type;
              return (
                <div
                  key={opt.type}
                  className={`rounded-xl border p-3 text-xs ${
                    opt.verdict === 'infeasible'
                      ? 'border-slate-800/70 bg-slate-950/50 opacity-75'
                      : isRec
                        ? 'border-teal-500/45 bg-teal-950/25'
                        : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-100">{opt.name}</span>
                        {isRec && (
                          <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-teal-200">
                            Best Standalone
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        N-removal: <strong className="text-slate-200">~{opt.nitrogenRemovalPct}%</strong> ·
                        O&amp;M: ~${opt.annualOmCost}/yr · {opt.timelineMonths}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-code font-semibold text-slate-100">
                        ${Math.round(opt.costLow / 1000)}k–${Math.round(opt.costHigh / 1000)}k
                      </div>
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          opt.verdict === 'feasible'
                            ? 'text-emerald-400'
                            : opt.verdict === 'conditional'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {opt.verdict}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">{opt.summary}</p>
                  {opt.blockers.length > 0 && (
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-rose-300">
                      {opt.blockers.map((b, i) => (
                        <div key={i} className="flex items-start gap-1">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 2026 Financial Aid & Affordability Estimator */}
        <section className="rounded-2xl border border-slate-700/80 bg-[#0b1a24] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-200">
              <DollarSign className="h-4 w-4 text-teal-400" />
              2026 Hawaiʻi Financial Aid Estimator
            </h3>
            <span className="font-mono-code text-[11px] text-slate-300">
              {aid.amiPct}% {aid.countyLabel} AMI
            </span>
          </div>

          {/* Interactive Household Inputs */}
          <div className="space-y-2.5 rounded-xl bg-slate-900/80 p-3 ring-1 ring-slate-800 text-xs">
            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Household Size</label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5, 6].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeHousehold({ ...household, householdSize: sz })}
                    className={`h-6 w-6 rounded-md text-[11px] font-semibold cursor-pointer ${
                      household.householdSize === sz
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-300">Gross Annual Household Income</span>
                <span className="font-mono-code font-semibold text-teal-200">
                  ${household.annualIncome.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min={30000}
                max={260000}
                step={5000}
                value={household.annualIncome}
                onChange={(e) =>
                  onChangeHousehold({ ...household, annualIncome: Number(e.target.value) })
                }
                className="w-full accent-teal-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-0.5 text-[11px] text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={household.isPrimaryResidence}
                  onChange={(e) =>
                    onChangeHousehold({ ...household, isPrimaryResidence: e.target.checked })
                  }
                  className="accent-teal-400"
                />
                Primary Residence
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={household.isSenior62Plus}
                  onChange={(e) =>
                    onChangeHousehold({ ...household, isSenior62Plus: e.target.checked })
                  }
                  className="accent-teal-400"
                />
                Owner 62+ (USDA Grant)
              </label>
            </div>
          </div>

          {/* Net Cost Summary */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/90 p-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Est. Grants/Aid</div>
              <div className="font-mono-code text-xs font-bold text-emerald-400 mt-0.5">
                -${aid.totalEstimatedGrants.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/90 p-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Net Out-of-Pocket</div>
              <div className="font-mono-code text-xs font-bold text-white mt-0.5">
                ${aid.netCostAfterGrants.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-teal-500/15 p-2 ring-1 ring-teal-500/35">
              <div className="text-[10px] text-teal-200">Est. Monthly</div>
              <div className="font-mono-code text-xs font-bold text-teal-100 mt-0.5">
                ${aid.estimatedMonthlyPayment}/mo
              </div>
            </div>
          </div>

          {/* Matched Programs */}
          <div className="space-y-1.5">
            {aid.programs.map((prog) => (
              <div
                key={prog.id}
                className={`rounded-xl border p-2.5 text-[11px] ${
                  prog.eligible
                    ? 'border-emerald-500/35 bg-emerald-950/20'
                    : 'border-slate-800/80 bg-slate-950/40 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-100">{prog.name}</div>
                    <div className="text-[10px] text-slate-400">{prog.agency}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                      prog.eligible
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {prog.eligible ? 'Likely Eligible' : 'Not Matched'}
                  </span>
                </div>
                <p className="mt-1 text-slate-300 leading-relaxed">{prog.eligibilityReason}</p>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-slate-900/80 p-2.5 text-[10px] text-slate-400 leading-relaxed">
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
            <span>{aid.expiredTaxCreditNotice}</span>
          </div>
        </section>
      </div>

      {/* Sticky Footer CTA */}
      <div className="shrink-0 border-t border-slate-800 bg-[#071118]/95 p-3">
        <button
          type="button"
          onClick={onOpenBrief}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-teal-500/20 hover:from-teal-400 hover:to-cyan-400 transition-all cursor-pointer"
        >
          <FileText className="h-4 w-4" />
          Generate Printable Conversion Brief (Engineer / HGIA / County)
        </button>
      </div>
    </div>
  );
}
