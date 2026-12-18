import { CheckCircle2, Copy, Printer, X } from 'lucide-react';
import { useState } from 'react';
import type {
  CesspoolRecord,
  ClusterZone,
  FinancialAidSummary,
  ParcelFeasibility,
} from '../types/cesspool';

export type BriefPayload =
  | {
      kind: 'homeowner';
      regionName: string;
      shareUrl: string;
      streetAddress: string | null;
      cesspool: CesspoolRecord;
      feasibility: ParcelFeasibility;
      aid: FinancialAidSummary;
      cluster: ClusterZone | null;
    }
  | {
      kind: 'cluster';
      regionName: string;
      shareUrl: string;
      cluster: ClusterZone;
      members: CesspoolRecord[];
    };

interface BriefModalProps {
  payload: BriefPayload | null;
  onClose: () => void;
}

export function BriefModal({ payload, onClose }: BriefModalProps) {
  const [copied, setCopied] = useState(false);

  if (!payload) return null;

  const handleCopySummary = () => {
    let text = '';
    if (payload.kind === 'homeowner') {
      const { cesspool: cp, feasibility: f, aid, cluster } = payload;
      text = [
        `MAKAIMAP (makaimap.org) — HAWAIʻI CESSPOOL CONVERSION BRIEF`,
        payload.streetAddress ? `Address: ${payload.streetAddress}` : null,
        `TMK: ${cp.tmkFormatted} | Ahupuaʻa: ${cp.ahupuaa} | Zoning: ${cp.zoningCode || 'N/A'} | Official Priority: Level ${cp.priorityLevel} (${cp.prioritySource})`,
        `Lot Area: ${cp.lotAreaSqFt ? cp.lotAreaSqFt.toLocaleString() + ' sq ft' : 'N/A'} | UIC: ${cp.uicZone || 'N/A'} | FEMA Flood: ${cp.floodZone || 'N/A'} | Nearest Sewer Main: ${cp.nearestSewerMainM != null ? cp.nearestSewerMainM + ' m' : 'N/A'}`,
        f.noFeasibleStandalone
          ? `Standalone Onsite Screening: No feasible standalone onsite option under GIS screen (hypothetical ATU proxy $${f.recommendedIndividual.costLow.toLocaleString()}–$${f.recommendedIndividual.costHigh.toLocaleString()}; shared cluster or municipal sewer required)`
          : `Recommended Individual System: ${f.recommendedIndividual.name} ($${f.recommendedIndividual.costLow.toLocaleString()}–$${f.recommendedIndividual.costHigh.toLocaleString()})`,
        `2026 Aid Estimate (${aid.amiPct}% ${aid.countyLabel} AMI): Est. Grants/Subsidies $${aid.totalEstimatedGrants.toLocaleString()} | Net Cost ~$${aid.netCostAfterGrants.toLocaleString()} (~$${aid.estimatedMonthlyPayment}/mo at ${aid.bestLoanAprPct}% APR)`,
        cluster
          ? `Neighbor Cluster Opportunity: ${cluster.name} (${cluster.parcelCount} parcels) — Est. Cluster Cost $${cluster.costPerParcelCluster.toLocaleString()}/home (saves ~${cluster.savingsPct}% vs. individual)`
          : `Cluster Opportunity: Standalone parcel under current proximity threshold.`,
        `Direct Link: ${payload.shareUrl}`,
        `Data Source: Hawaiʻi Statewide GIS Program (geodata.hawaii.gov) — UH Sea Grant/DOH HCPT & OSDS.`,
      ]
        .filter(Boolean)
        .join('\n');
    } else {
      const { cluster: cl } = payload;
      text = [
        `MAKAIMAP (makaimap.org) — NEIGHBORHOOD CLUSTER ACTION SHEET`,
        `Cluster: ${cl.name} (Rank #${cl.rank}, ROI Score ${cl.roiScore}/100)`,
        `Strategy: ${cl.strategy === 'sewer_extension' ? 'Municipal Sewer Extension' : 'Decentralized Cluster Treatment Plant'} (${cl.collectionTech === 'low_pressure_step' ? 'Low-Pressure STEP' : 'Gravity Sewer'})`,
        `Scope: ${cl.parcelCount} parcels (${cl.priority1Count} Priority 1, ${cl.tightLotsUnlocked} tight/constrained lots unlocked, ${cl.slrExposedCount} SLR-exposed)`,
        `Est. Collection Piping (MST): ${cl.mstPipeLengthM.toLocaleString()} m`,
        `Economics: Cluster Total $${cl.clusterTotalCost.toLocaleString()} ($${cl.costPerParcelCluster.toLocaleString()}/home) vs Individual $${cl.individualTotalCost.toLocaleString()} ($${cl.costPerParcelIndividual.toLocaleString()}/home) -> Est. Savings $${cl.totalSavings.toLocaleString()} (${cl.savingsPct}%)`,
        `Environmental Impact: ${cl.totalEffluentGpd.toLocaleString()} gal/day treated | ${cl.annualNitrogenKgDiverted.toLocaleString()} kg N/yr diverted ($${cl.costPerKgNitrogen10Yr}/kg N over 10 yrs)`,
        `Data Source: Hawaiʻi Statewide GIS Program (geodata.hawaii.gov) — UH Sea Grant/DOH HCPT & OSDS.`,
      ].join('\n');
    }
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="print-surface relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl">
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {payload.kind === 'homeowner'
              ? 'Homeowner Conversion Brief · Ready for Engineer / HGIA / County'
              : 'Planner & Neighborhood Board Cluster Action Sheet'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-6 text-sm leading-relaxed">
          <div className="flex items-start justify-between border-b-2 border-teal-700 pb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                MakaiMap · makaimap.org · Hawaiʻi Act 125 Conversion Planner
              </div>
              <h2 className="font-display text-3xl text-slate-900 mt-0.5">
                {payload.kind === 'homeowner'
                  ? payload.streetAddress
                    ? `${payload.streetAddress}`
                    : `Parcel Conversion Brief: TMK ${payload.cesspool.tmkFormatted}`
                  : `Cluster Action Sheet: ${payload.cluster.name}`}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {payload.kind === 'homeowner' ? `TMK ${payload.cesspool.tmkFormatted} · ` : ''}
                {payload.regionName} · Generated{' '}
                {new Date().toLocaleDateString('en-US', { dateStyle: 'long' })} ·{' '}
                <span className="font-mono-code text-teal-700">{payload.shareUrl}</span>
              </p>
            </div>
            <div className="text-right">
              <div className="inline-block rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800">
                {payload.kind === 'homeowner'
                  ? `Priority Level ${payload.cesspool.priorityLevel}`
                  : `ROI Score ${payload.cluster.roiScore}/100`}
              </div>
            </div>
          </div>

          {payload.kind === 'homeowner' ? (
            <>
              {/* Homeowner Key Facts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Ahupuaʻa / Zoning</div>
                  <div className="font-semibold text-slate-900">
                    {payload.cesspool.ahupuaa} · {payload.cesspool.zoningCode || 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Lot Area / UIC</div>
                  <div className="font-semibold text-slate-900">
                    {payload.cesspool.lotAreaSqFt
                      ? `${payload.cesspool.lotAreaSqFt.toLocaleString()} sf`
                      : 'Verify'}{' '}
                    · {payload.cesspool.aboveUicLine ? 'Above UIC' : 'Below UIC'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">County Sewer Main</div>
                  <div className="font-semibold text-slate-900">
                    {payload.cesspool.nearestSewerMainM != null
                      ? `${payload.cesspool.nearestSewerMainM} m${payload.cesspool.nearestSewerDiameterIn ? ` (${payload.cesspool.nearestSewerDiameterIn}″)` : ''}`
                      : 'Unsewered'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">FEMA / Effluent</div>
                  <div className="font-semibold text-slate-900">
                    Zone {payload.cesspool.floodZone || 'X'} · {payload.cesspool.effluentGpd} gpd
                  </div>
                </div>
              </div>

              {/* HAR 11-62 Site Checks */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  1. HAR Title 11, Chapter 62 Preliminary Site Screening
                </h3>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-slate-500">
                      <th className="py-1.5 pr-3">Rule Check</th>
                      <th className="py-1.5 pr-3">Measured (GIS)</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5">Engineering Implication</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payload.feasibility.checks.map((ck) => (
                      <tr key={ck.id}>
                        <td className="py-2 pr-3 font-medium text-slate-800">
                          {ck.label}
                          <div className="text-[10px] text-slate-500">{ck.citation}</div>
                        </td>
                        <td className="py-2 pr-3 font-mono-code text-[11px] text-slate-700">
                          {ck.measuredValue}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${
                              ck.status === 'no_gis_flag'
                                ? 'bg-teal-100 text-teal-800'
                                : ck.status === 'verify'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {ck.status === 'no_gis_flag'
                              ? 'No GIS Flag'
                              : ck.status === 'verify'
                                ? 'Verify'
                                : 'GIS Blocker'}
                          </span>
                        </td>
                        <td className="py-2 text-slate-600">{ck.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Cost & 2026 Financial Assistance */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    2. Recommended Pathways
                  </h3>
                  <ul className="space-y-2 text-xs">
                    {payload.feasibility.options.map((opt) => (
                      <li key={opt.type} className="flex justify-between gap-2">
                        <span className="font-medium text-slate-800">
                          {opt.shortName}{' '}
                          <span className="text-[10px] uppercase text-slate-500">({opt.verdict})</span>
                        </span>
                        <span className="font-mono-code text-slate-700">
                          ${opt.costLow.toLocaleString()}–${opt.costHigh.toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 mb-2">
                    3. 2026 Financial Aid Match ({payload.aid.amiPct}% {payload.aid.countyLabel} AMI)
                  </h3>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Est. System Cost:</span>
                      <span className="font-mono-code font-semibold">${payload.aid.baselineSystemCost.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>Est. Grants / Subsidies:</span>
                      <span className="font-mono-code font-semibold">-${payload.aid.totalEstimatedGrants.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between border-t border-teal-200 pt-1 font-bold text-slate-900">
                      <span>Net Financed Amount:</span>
                      <span className="font-mono-code">${payload.aid.netCostAfterGrants.toLocaleString()} (~${payload.aid.estimatedMonthlyPayment}/mo)</span>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-700">
                    {payload.aid.programs
                      .filter((p) => p.eligible)
                      .map((p) => (
                        <div key={p.id}>• <strong>{p.name}</strong> ({p.agency})</div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Cluster Callout */}
              {payload.cluster && (
                <div className="rounded-xl border-2 border-teal-600/40 bg-teal-50/40 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    4. Shared Neighborhood Cluster Opportunity — {payload.cluster.name}
                  </h3>
                  <p className="text-xs text-slate-700 mt-1">
                    Your parcel sits within a contiguous group of <strong>{payload.cluster.parcelCount} neighboring cesspools</strong> ({payload.cluster.priority1Count} Priority 1).
                    A shared {payload.cluster.strategy === 'sewer_extension' ? 'municipal sewer extension' : 'decentralized cluster wastewater system'} using{' '}
                    {payload.cluster.collectionTech === 'low_pressure_step' ? 'low-pressure STEP piping' : 'gravity collection'} (~{payload.cluster.mstPipeLengthM.toLocaleString()} m estimated piping)
                    is projected at <strong>${payload.cluster.costPerParcelCluster.toLocaleString()}/home</strong> — saving roughly{' '}
                    <strong>{payload.cluster.savingsPct}% (${payload.cluster.savingsPerParcel.toLocaleString()}/home)</strong> versus converting individually while unlocking{' '}
                    {payload.cluster.tightLotsUnlocked} constrained lots.
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Cluster Action Sheet */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Parcels Included</div>
                  <div className="font-semibold text-slate-900">
                    {payload.cluster.parcelCount} ({payload.cluster.priority1Count} P1)
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Cluster Capital Cost</div>
                  <div className="font-semibold text-slate-900">
                    ${(payload.cluster.clusterTotalCost / 1_000_000).toFixed(2)}M (${payload.cluster.costPerParcelCluster.toLocaleString()}/lot)
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Savings vs Individual</div>
                  <div className="font-semibold text-emerald-700">
                    ${payload.cluster.totalSavings.toLocaleString()} ({payload.cluster.savingsPct}%)
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">Reef Nitrogen Diverted</div>
                  <div className="font-semibold text-teal-800">
                    {payload.cluster.annualNitrogenKgDiverted.toLocaleString()} kg N/yr
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <h3 className="font-bold uppercase tracking-wider text-slate-600">
                  Engineering &amp; Financing Architecture
                </h3>
                <p>
                  <strong>Recommended System:</strong>{' '}
                  {payload.cluster.strategy === 'sewer_extension'
                    ? `County Sewer Main Extension (${payload.cluster.minNearestSewerMainM != null ? `${payload.cluster.minNearestSewerMainM} m from active ${payload.cluster.nearestSewerDiameterIn ? `${payload.cluster.nearestSewerDiameterIn}″ ` : ''}sewer main` : 'adjacent sewer corridor'})`
                    : 'Decentralized Neighborhood Cluster Treatment Plant (MBR / Advanced Media)'}
                </p>
                <p>
                  <strong>Collection Network:</strong>{' '}
                  {payload.cluster.collectionTech === 'low_pressure_step'
                    ? 'Low-Pressure STEP / Grinder Pump Network (suited for flat/coastal terrain & SLR resilience)'
                    : 'Gravity Collection Sewer (favorable upland elevation gradient)'}{' '}
                  · Estimated Minimum Spanning Tree pipe length:{' '}
                  <strong>{payload.cluster.mstPipeLengthM.toLocaleString()} meters</strong>
                </p>
                <p>
                  <strong>10-Year Cost Effectiveness:</strong> ${payload.cluster.costPerKgNitrogen10Yr}/kg nitrogen diverted ·{' '}
                  {payload.cluster.tightLotsUnlocked} tight/infeasible lots unlocked · {payload.cluster.slrExposedCount} SLR-exposed lots moved off-site
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-700 pt-1">
                  {payload.cluster.rationale.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Included TMK Parcels (Showing up to 25 of {payload.members.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 font-mono-code text-[11px]">
                  {payload.members.slice(0, 25).map((m) => (
                    <div key={m.id} className="rounded border border-slate-200 px-2 py-1 flex justify-between">
                      <span>{m.tmkFormatted}</span>
                      <span className="text-slate-500">P{m.priorityLevel}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Disclaimer for Government / Legal Trust */}
          <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <strong>Independent Civic Tool — Not an Official Government Document:</strong> MakaiMap (<code>makaimap.org</code>) is an independent public-interest planning tool and is not affiliated with or endorsed by the State of Hawaiʻi, DOH, HGIA, or any County agency. Screening metrics derive from public Hawaiʻi Statewide GIS (<code>geodata.hawaii.gov</code>) and County GIS layers paired with HAR Title 11, Chapter 62 thresholds. Final wastewater design requires a site percolation evaluation and stamped plans by a Hawaiʻi-licensed civil engineer reviewed by the Hawaiʻi Department of Health Wastewater Branch.
          </div>
        </div>
      </div>
    </div>
  );
}
