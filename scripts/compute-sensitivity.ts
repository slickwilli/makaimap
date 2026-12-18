/**
 * Reproducible statewide sensitivity, Monte Carlo, lifecycle NPC, and
 * per-cluster robustness report generator.
 *
 * Usage:
 *   npm run sensitivity
 *   npm run sensitivity -- --json /tmp/makaimap-sensitivity.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../src/engines/feasibility';
import { runClusterOptimization } from '../src/engines/clusterOptimizer';
import {
  ROBUSTNESS_TIER_LABELS,
  computeClusterSensitivity,
} from '../src/engines/sensitivity';
import type {
  ClusterRobustnessTier,
  OptimizerConfig,
  ParcelFeasibility,
  RegionDataset,
  RegionManifestEntry,
} from '../src/types/cesspool';

const DEFAULT_CLUSTER_CONFIG: OptimizerConfig = {
  maxSpacingMeters: 120,
  minClusterSize: 8,
  maxClusterSize: 55,
  priorityFilter: 'p1_p2',
  townFilter: 'ALL',
  targetBudgetMillions: 15,
};

function fmtM(usd: number): string {
  const m = usd / 1e6;
  return `${m >= 0 ? '+' : '-'}$${Math.abs(m).toFixed(1)}M`;
}

function fmtAbsM(usd: number): string {
  return `$${(usd / 1e6).toFixed(1)}M`;
}

async function main() {
  const jsonFlagIdx = process.argv.indexOf('--json');
  const jsonOutPath = jsonFlagIdx >= 0 ? process.argv[jsonFlagIdx + 1] : null;

  const dataDir = path.resolve('public/data');
  const regions = JSON.parse(
    await fs.readFile(path.join(dataDir, 'regions.json'), 'utf8')
  ) as RegionManifestEntry[];

  const inputs: Array<{
    cesspools: RegionDataset['cesspools'];
    feasibilityById: Map<string, ParcelFeasibility>;
    clusters: ReturnType<typeof runClusterOptimization>['clusters'];
  }> = [];

  let totalCesspools = 0;
  let totalUniqueParcels = 0;
  let totalMultiCesspoolParcels = 0;
  let totalNoFeasibleStandaloneAll = 0;
  let maxClusterMstEdgeM = 0;
  let clustersExceedingMaxSpacing = 0;
  let effMatched = 0;
  let effUnmatched = 0;
  let nitrogenMatched = 0;
  let nitrogenZeroDespiteEffMatch = 0;
  let totalP1 = 0;
  let totalP2 = 0;
  let totalP3 = 0;
  let totalUic = 0;
  let totalSfha = 0;
  let totalSewer150 = 0;
  let totalEffluentGpd = 0;
  let totalNitrogenKgYr = 0;
  let totalTight = 0;
  let totalSlr = 0;
  let totalClusterUic = 0;
  let totalNDiv = 0;
  let totalPipeM = 0;
  let gravityCount = 0;
  let stepCount = 0;
  let sewerExtCount = 0;
  let decentCount = 0;

  const regionRows: Array<Record<string, unknown>> = [];

  for (const reg of regions) {
    const raw = JSON.parse(
      await fs.readFile(path.join(dataDir, `${reg.id}.json`), 'utf8')
    ) as RegionDataset;
    const feasMap = new Map<string, ParcelFeasibility>();
    let regEff = 0;
    let regN = 0;
    const regUniqueTmks = new Set<string>();
    const regMultiTmks = new Set<string>();
    for (const cp of raw.cesspools) {
      totalCesspools++;
      if (cp.tmk) {
        regUniqueTmks.add(cp.tmk);
        if ((cp.parcelCesspoolCount ?? 1) > 1) regMultiTmks.add(cp.tmk);
      }
      const hasEff = cp.effluentSource === 'DOH OSDS';
      if (hasEff) {
        effMatched++;
        regEff++;
      } else {
        effUnmatched++;
      }
      const hasN =
        cp.nitrogenSource != null
          ? cp.nitrogenSource === 'DOH OSDS'
          : hasEff && cp.nitrogenKgDay !== 0.14;
      if (hasN) {
        nitrogenMatched++;
        regN++;
      } else if (hasEff) {
        nitrogenZeroDespiteEffMatch++;
      }
      const feas = evaluateParcelFeasibility(cp);
      if (feas.noFeasibleStandalone) totalNoFeasibleStandaloneAll++;
      feasMap.set(cp.id, feas);
    }
    totalUniqueParcels += raw.meta.uniqueParcelCount ?? regUniqueTmks.size;
    totalMultiCesspoolParcels += raw.meta.multiCesspoolParcelCount ?? regMultiTmks.size;

    const opt = runClusterOptimization(raw.cesspools, feasMap, DEFAULT_CLUSTER_CONFIG);
    inputs.push({ cesspools: raw.cesspools, feasibilityById: feasMap, clusters: opt.clusters });

    const p1 = raw.meta.priorityCounts['1'] || 0;
    const p2 = raw.meta.priorityCounts['2'] || 0;
    const p3 = raw.meta.priorityCounts['3'] || 0;
    totalP1 += p1;
    totalP2 += p2;
    totalP3 += p3;
    totalUic += raw.meta.uicAboveCount || 0;
    totalSfha += raw.meta.sfhaCount || 0;
    totalSewer150 += raw.meta.sewerWithin150mCount || 0;
    totalEffluentGpd += raw.meta.totalEffluentGpd || 0;
    totalNitrogenKgYr += raw.meta.totalNitrogenKgYr || 0;

    let rSew = 0;
    let rDec = 0;
    let rTight = 0;
    let rNDiv = 0;
    let rSevere = 0;
    let rMod = 0;
    for (const cl of opt.clusters) {
      if (cl.strategy === 'sewer_extension') {
        sewerExtCount++;
        rSew++;
      } else {
        decentCount++;
        rDec++;
      }
      if (cl.collectionTech === 'gravity_sewer') gravityCount++;
      else stepCount++;
      totalTight += cl.tightLotsUnlocked;
      rTight += cl.tightLotsUnlocked;
      totalSlr += cl.slrExposedCount;
      totalClusterUic += cl.uicAboveCount;
      totalNDiv += cl.annualNitrogenKgDiverted;
      rNDiv += cl.annualNitrogenKgDiverted;
      totalPipeM += cl.mstPipeLengthM;
      if (cl.maxMstEdgeM > maxClusterMstEdgeM) maxClusterMstEdgeM = cl.maxMstEdgeM;
      if (cl.maxMstEdgeM > DEFAULT_CLUSTER_CONFIG.maxSpacingMeters + 0.05) {
        clustersExceedingMaxSpacing++;
      }
      if (cl.robustnessTier === 'saves_severe_stress') rSevere++;
      if (cl.robustnessTier === 'saves_moderate_stress') rMod++;
    }

    regionRows.push({
      id: reg.id,
      shortName: reg.shortName,
      county: reg.county,
      total: raw.meta.totalCesspools,
      p1,
      p2,
      p3,
      effMatched: regEff,
      nMatched: regN,
      sewer150: raw.meta.sewerWithin150mCount || 0,
      clusters: opt.clusterCount,
      clustered: opt.clusteredParcels,
      sewerExt: rSew,
      decent: rDec,
      tightUnlocked: rTight,
      baseIndivUsd: opt.totalIndividualCostAllClusters,
      baseClusterUsd: opt.totalClusterCostAllClusters,
      baseSavingsUsd: opt.totalSavingsAllClusters,
      baseSavingsPct:
        opt.totalIndividualCostAllClusters > 0
          ? Math.round((opt.totalSavingsAllClusters / opt.totalIndividualCostAllClusters) * 100)
          : 0,
      nDivertedKgYr: rNDiv,
      severeRobustClusters: rSevere,
      moderatePlusRobustClusters: rSevere + rMod,
    });
  }

  const sensitivity = computeClusterSensitivity(inputs);

  const report = {
    generatedAt: new Date().toISOString(),
    statewide: {
      totalCesspools,
      uniqueParcelCount: totalUniqueParcels,
      multiCesspoolParcelCount: totalMultiCesspoolParcels,
      noFeasibleStandaloneAll: totalNoFeasibleStandaloneAll,
      maxClusterMstEdgeM,
      clustersExceedingMaxSpacing,
      p1: totalP1,
      p2: totalP2,
      p3: totalP3,
      p12Total: totalP1 + totalP2,
      effluentMatched: effMatched,
      effluentUnmatched: effUnmatched,
      effluentMatchPct: Math.round((effMatched / totalCesspools) * 1000) / 10,
      nitrogenMatched,
      nitrogenZeroDespiteEffluentMatch: nitrogenZeroDespiteEffMatch,
      nitrogenMatchPct: Math.round((nitrogenMatched / totalCesspools) * 1000) / 10,
      stateCcwgFourIslandReferenceMgd: 49.03,
      stateCcwgTable1TotalWithMolokaiMgd: 49.87,
      uicAboveCount: totalUic,
      sfhaCount: totalSfha,
      sewerWithin150m: totalSewer150,
      totalEffluentGpd,
      totalNitrogenKgYr,
      totalPipeKm: Math.round((totalPipeM / 1000) * 10) / 10,
      gravityClusters: gravityCount,
      stepClusters: stepCount,
      sewerExtClusters: sewerExtCount,
      decentralizedClusters: decentCount,
      tightLotsUnlocked: totalTight,
      slrClusteredParcels: totalSlr,
      uicClusteredParcels: totalClusterUic,
      nitrogenDivertedKgYr: totalNDiv,
    },
    regions: regionRows,
    sensitivity,
  };

  if (jsonOutPath) {
    await fs.writeFile(jsonOutPath, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log('\n=== MakaiMap Statewide Sensitivity, Lifecycle NPC & Robustness Report ===');
  console.log(
    `Cesspools vs Parcels  : ${totalCesspools.toLocaleString()} cesspools across ${totalUniqueParcels.toLocaleString()} unique TMKs (${totalMultiCesspoolParcels.toLocaleString()} multi-cesspool TMKs)`
  );
  console.log(
    `OSDS Effluent Matched : ${effMatched.toLocaleString()} / ${totalCesspools.toLocaleString()} (${report.statewide.effluentMatchPct}%, ${effUnmatched.toLocaleString()} unmatched) | Conserved Total: ${(totalEffluentGpd / 1e6).toFixed(2)} MGD (vs. State CCWG 4-island ref 49.03 MGD; Table 1 incl. Molokaʻi/excl. Lānaʻi = 49.87 MGD)`
  );
  console.log(
    `OSDS Nitrogen Matched : ${nitrogenMatched.toLocaleString()} / ${totalCesspools.toLocaleString()} (${report.statewide.nitrogenMatchPct}%; ${effUnmatched.toLocaleString()} missing effluent+N, ${nitrogenZeroDespiteEffMatch.toLocaleString()} matched effluent w/ zero N flux) | Conserved Total: ${(totalNitrogenKgYr / 1e6).toFixed(3)}M kg/yr`
  );
  console.log(
    `Cluster Connectivity  : Max MST edge across all ${sensitivity.clusterCount} clusters = ${maxClusterMstEdgeM} m (${clustersExceedingMaxSpacing} exceeding ${DEFAULT_CLUSTER_CONFIG.maxSpacingMeters} m)`
  );
  const da = sensitivity.denominatorAudit;
  const uc = da.uniqueTmkConsolidationSensitivity;
  console.log(
    `Denominator Audit     : ${da.clusteredCesspoolSystems.toLocaleString()} cesspool systems on ${da.clusteredUniqueParcels.toLocaleString()} unique TMKs (${da.extraSystemsOverUniqueParcels.toLocaleString()} extra systems = ${da.extraSystemsSharePct}% across ${da.clustersContainingMultiCesspoolParcels} clusters; ${da.smallMulti2to5Parcels.tmkCount.toLocaleString()} 2–5 CP lots + ${da.largeMasterTmk6PlusParcels.tmkCount} 6+ CP master TMKs holding ${da.largeMasterTmk6PlusParcels.totalSystems.toLocaleString()} systems)`
  );
  console.log(
    `  Multi-CP TMK Impact : Extra standalone ${fmtAbsM(da.ifConsolidatedToOnePerParcelDelta.extraSystemsStandaloneMidUsd)} | Extra hookups (w/ eng) ${fmtAbsM(da.ifConsolidatedToOnePerParcelDelta.extraSystemsHookupsWithEngUsd)} | Extra treatment/tie-in (w/ eng) ${fmtAbsM(da.ifConsolidatedToOnePerParcelDelta.extraSystemsTreatmentPerHomeWithEngUsd)} | Extra 30y O&M+Repl PV@3%: Stand ${fmtAbsM(da.ifConsolidatedToOnePerParcelDelta.extraSystemsStandaloneOmReplPv3Usd)} vs Clust ${fmtAbsM(da.ifConsolidatedToOnePerParcelDelta.extraSystemsClusterOmReplPv3Usd)}`
  );
  console.log(
    `  Unique-TMK Case     : (${uc.uniqueConnections.toLocaleString()} unique TMK connections, fixed pipe/plant held constant): Base Cap ${fmtM(uc.baseCapitalSavingsUsd)} (${uc.baseCapitalSavingsPct}%, ${uc.positiveSavingsBaseClusterCount}/${sensitivity.clusterCount}) | Central Cap ${fmtM(uc.centralCapitalSavingsUsd)} (${uc.centralCapitalSavingsPct}%) | Base NPC@3% ${fmtM(uc.baseNpc3PctSavingsUsd)} | Robustness: ${uc.robustnessCounts.saves_severe_stress} severe, ${uc.robustnessCounts.saves_moderate_stress} mod (${uc.robustnessCounts.saves_severe_stress + uc.robustnessCounts.saves_moderate_stress} mod+)`
  );
  console.log(
    `Standalone Split (${sensitivity.clusteredParcels.toLocaleString()} cesspools on ${sensitivity.clusteredUniqueParcels.toLocaleString()} unique TMKs in ${sensitivity.clusterCount} clusters): ` +
      `ATU feasible/cond ${sensitivity.standaloneBaselineSplit.atuFeasibleOrConditionalPct}% (${sensitivity.standaloneBaselineSplit.atuFeasibleOrConditional.toLocaleString()}), ` +
      `No Feasible Standalone (enablement) ${sensitivity.standaloneBaselineSplit.noFeasibleStandalonePct}% (${sensitivity.standaloneBaselineSplit.noFeasibleStandalone.toLocaleString()}), ` +
      `Conventional ${sensitivity.standaloneBaselineSplit.conventionalSepticPct}% (${sensitivity.standaloneBaselineSplit.conventionalSeptic.toLocaleString()}), ` +
      `Direct Sewer ${sensitivity.standaloneBaselineSplit.directSewerPct}% (${sensitivity.standaloneBaselineSplit.directSewer.toLocaleString()})`
  );
  const eb = sensitivity.enablementBreakdown;
  console.log(
    `Enablement Separation : Hypothetical infeasible-ATU proxy = ${fmtAbsM(eb.hypotheticalInfeasibleAtuCapitalUsd)} (${eb.noFeasibleStandaloneCesspools.toLocaleString()} lots across ${eb.clustersWithAnyNoFeasible} clusters, majority in ${eb.clustersMajorityNoFeasible})`
  );
  console.log(
    `  Proportional Feasible-Only (${eb.proportionalFeasibleOnly.cesspoolCount.toLocaleString()} lots): Base Cap ${fmtM(eb.proportionalFeasibleOnly.allocatedBaseSavingsUsd)} (${eb.proportionalFeasibleOnly.allocatedBaseSavingsPct}%) | Central Cap ${fmtM(eb.proportionalFeasibleOnly.allocatedCentralSavingsUsd)} (${eb.proportionalFeasibleOnly.allocatedCentralSavingsPct}%)`
  );
  const pf = eb.pureFeasibleClustersOnly;
  console.log(
    `  Pure-Feasible Clusters Only (${pf.clusterCount} clusters, ${pf.cesspoolCount.toLocaleString()} lots, 0 infeasible): Base Cap ${fmtM(pf.baseSavingsUsd)} (${pf.baseSavingsPct}%) | Central Cap ${fmtM(pf.centralSavingsUsd)} (${pf.centralSavingsPct}%) | Robustness: ${pf.robustnessCounts.saves_severe_stress} severe, ${pf.robustnessCounts.saves_moderate_stress} moderate (${pf.robustnessCounts.saves_severe_stress + pf.robustnessCounts.saves_moderate_stress} mod+), ${pf.robustnessCounts.saves_base_only} base-only, ${pf.robustnessCounts.does_not_save_base} non-saving`
  );
  console.log(
    `Nitrogen Reduction    : Gross cluster diverted ${(eb.nitrogenComparison.grossClusterDivertedKgYr / 1e3).toFixed(1)} t/yr | Incremental w/ hypothetical ATUs: ${(eb.nitrogenComparison.incrementalNitrogenReductionKgYr / 1e3).toFixed(1)} t/yr | Incremental w/o hypothetical ATUs (infeasible=0%): ${(eb.nitrogenComparison.incrementalWithoutHypotheticalStandaloneKgYr / 1e3).toFixed(1)} t/yr | Feasible-only subset incremental: ${(eb.nitrogenComparison.feasibleOnlySubsetIncrementalKgYr / 1e3).toFixed(1)} t/yr`
  );

  console.log('\nPer-Cluster Robustness Tiers:');
  for (const tier of Object.keys(ROBUSTNESS_TIER_LABELS) as ClusterRobustnessTier[]) {
    console.log(
      `  - ${ROBUSTNESS_TIER_LABELS[tier].padEnd(28)}: ${sensitivity.robustnessCounts[tier]}`
    );
  }

  console.log('\nScenario Table (Capital vs. 30-Year Lifecycle NPC at 0%, 3%, 5%):');
  for (const s of sensitivity.scenarios) {
    const lc0 = s.lifecycleByDiscountRate.find((l) => l.discountRate === 0)!;
    const lc3 = s.lifecycleByDiscountRate.find((l) => l.discountRate === 0.03)!;
    const lc5 = s.lifecycleByDiscountRate.find((l) => l.discountRate === 0.05)!;
    console.log(
      `  [${s.scenarioKind.padEnd(9)}] ${s.label.padEnd(40)} | Cap ${fmtAbsM(s.standaloneTotalUsd)} vs ${fmtAbsM(s.clusterTotalUsd)} => ${fmtM(s.savingsUsd)} (${s.savingsPct >= 0 ? '+' : ''}${s.savingsPct}%, ${s.positiveSavingsClusterCount}/${sensitivity.clusterCount}) | NPC@0% ${fmtM(lc0.savingsNpcUsd)} (${lc0.savingsNpcPct >= 0 ? '+' : ''}${lc0.savingsNpcPct}%) | NPC@3% ${fmtM(lc3.savingsNpcUsd)} (${lc3.savingsNpcPct >= 0 ? '+' : ''}${lc3.savingsNpcPct}%) | NPC@5% ${fmtM(lc5.savingsNpcUsd)} (${lc5.savingsNpcPct >= 0 ? '+' : ''}${lc5.savingsNpcPct}%)`
    );
  }

  const mc = sensitivity.monteCarlo;
  console.log(`\nSeeded Parameter Sweep (${mc.draws.toLocaleString()} draws, seed=${mc.seed}, uniform draw shared across all clusters; placeholder triangular ranges):`);
  for (const [k, d] of Object.entries(mc.distributions)) {
    console.log(`  - ${k}: Triangular(${d.min}, ${d.mode}, ${d.max}) — ${d.rationale}`);
  }
  console.log(
    `  Capital Savings : Median ${fmtM(mc.capitalSavings.medianSavingsUsd)} | P10..P90 ${fmtM(mc.capitalSavings.p10SavingsUsd)} to ${fmtM(mc.capitalSavings.p90SavingsUsd)}`
  );
  for (const lc of mc.lifecycleSavingsByDiscountRate) {
    console.log(
      `  30-yr NPC @${Math.round(lc.discountRate * 100)}%   : Median ${fmtM(lc.medianSavingsUsd)} | P10..P90 ${fmtM(lc.p10SavingsUsd)} to ${fmtM(lc.p90SavingsUsd)}`
    );
  }

  const la = sensitivity.lifecycleAnalysis;
  console.log(
    `\n=== Item 5: 30-Year Lifecycle NPC Sensitivity @3% Real Discount Rate (2.5% CPI Deflation, Default ${la.defaultUsageKgalPerMo} kgal/mo Median) ===`
  );
  console.log('Rate Path × Replacement Matrix (0% post-schedule real esc, 6 kgal median):');
  for (const r of la.matrixAt3Pct) {
    console.log(
      `  [${r.ratePath.padEnd(22)} | ${r.replacementCase.padEnd(4)}] Base NPC ${fmtM(r.baseMidpointNpcSavingsUsd)} | Central NPC ${fmtM(r.centralBenchmarkNpcSavingsUsd)} | Δ(LC-Cap) ${fmtM(r.lifecycleMinusCapitalDeltaUsd)} = Sewer ${fmtM(r.sewerBillsDeltaUsd)} + O&M ${fmtM(r.omServiceDeltaUsd)} + Repl ${fmtM(r.replacementDeltaUsd)}`
    );
  }
  console.log('\nUsage Benchmark Sensitivity @3% (mid replacement, 0% post-schedule real esc):');
  for (const r of la.usageBenchmarkRowsAt3Pct) {
    console.log(
      `  [${r.ratePath.padEnd(22)} | ${r.usageBenchmark.padEnd(6)}] Base NPC ${fmtM(r.baseMidpointNpcSavingsUsd)} | Central NPC ${fmtM(r.centralBenchmarkNpcSavingsUsd)} | Sewer Δ ${fmtM(r.sewerBillsDeltaUsd)}`
    );
  }
  console.log('\nPost-Schedule Real Escalation Sensitivity @3% (mid replacement, 6 kgal median):');
  for (const r of la.postScheduleEscalationRowsAt3Pct) {
    console.log(
      `  [${r.ratePath.padEnd(22)} | +${Math.round(r.postScheduleRealEscalation * 100)}% real] Base NPC ${fmtM(r.baseMidpointNpcSavingsUsd)} | Central NPC ${fmtM(r.centralBenchmarkNpcSavingsUsd)} | Sewer Δ ${fmtM(r.sewerBillsDeltaUsd)}`
    );
  }
  console.log('\nSplit by Cluster Type @3% (mid replacement, 6 kgal median, 0% post-schedule real esc):');
  for (const s of la.byClusterTypeAt3Pct) {
    console.log(
      `  [${s.ratePath.padEnd(22)} | ${s.label.padEnd(27)}] ${String(s.clusterCount).padStart(4)} clust (${String(s.parcelCount).padStart(5)} parcels) | Base Cap ${fmtM(s.baseCapitalSavingsUsd)} -> NPC ${fmtM(s.baseNpcSavingsUsd)} | Δ ${fmtM(s.lifecycleMinusCapitalDeltaUsd)} (Sewer ${fmtM(s.sewerBillsDeltaUsd)}, O&M ${fmtM(s.omServiceDeltaUsd)}, Repl ${fmtM(s.replacementDeltaUsd)})`
    );
  }
  console.log('\nDecentralized Cluster O&M Sensitivity @3% (mid replacement, 6 kgal median, 0% post-schedule real esc):');
  for (const r of la.clusterOmRowsAt3Pct) {
    console.log(
      `  [${r.ratePath.padEnd(22)} | ${r.clusterOmCase.padEnd(4)} $${r.clusterAnnualOmPerHomeUsd}/yr] Base NPC ${fmtM(r.baseMidpointNpcSavingsUsd)} | Central NPC ${fmtM(r.centralBenchmarkNpcSavingsUsd)} | Statewide Δ ${fmtM(r.lifecycleMinusCapitalDeltaUsd)} | Decent-Only Δ ${fmtM(r.decentralizedOnlyDeltaUsd)}`
    );
  }
  console.log(
    `  Full 3×3×3 cross (3 rate paths × 3 repl × 3 cluster O&M @3%, 6 kgal): Base NPC ${fmtM(la.coreRangeAt3Pct.withClusterOmBaseNpcMinUsd)} to ${fmtM(la.coreRangeAt3Pct.withClusterOmBaseNpcMaxUsd)} | Central NPC ${fmtM(la.coreRangeAt3Pct.withClusterOmCentralNpcMinUsd)} to ${fmtM(la.coreRangeAt3Pct.withClusterOmCentralNpcMaxUsd)}`
  );
  console.log('\nSewer Extension Evidence Split @3% (Mapped County Mains vs. Kauaʻi WWTP Fallback):');
  for (const s of la.sewerExtEvidenceSplitAt3Pct) {
    console.log(
      `  [${s.ratePath.padEnd(22)} | ${s.label.padEnd(54)}] ${String(s.clusterCount).padStart(3)} clust (${String(s.parcelCount).padStart(5)} parcels) | Base Cap ${fmtM(s.baseCapitalSavingsUsd)} -> NPC ${fmtM(s.baseNpcSavingsUsd)} | Δ ${fmtM(s.lifecycleMinusCapitalDeltaUsd)} (Sewer ${fmtM(s.sewerBillsDeltaUsd)}, O&M ${fmtM(s.omServiceDeltaUsd)}, Repl ${fmtM(s.replacementDeltaUsd)})`
    );
  }
  const kauaiFbSlice = la.sewerExtEvidenceSplitAt3Pct.find(
    (s) => s.ratePath === 'scheduled_escalation' && s.key === 'sewer_ext_kauai_fallback'
  );
  console.log(
    `  Kauaʻi ${kauaiFbSlice?.clusterCount ?? 0} WWTP-fallback clusters reclassified as decentralized (lifecycle-only delta @3%, mid O&M/repl): ${fmtM(la.coreRangeAt3Pct.kauaiFallbackReclassifiedDeltaUsd)}`
  );
  console.log('\nSplit by County @3% (mid replacement, 6 kgal median, 0% post-schedule real esc):');
  for (const s of la.byCountyAt3Pct) {
    console.log(
      `  [${s.ratePath.padEnd(22)} | ${s.key.padEnd(8)}] ${String(s.clusterCount).padStart(3)} clust (${String(s.sewerExtClusterCount).padStart(3)} sew/${String(s.decentralizedClusterCount).padStart(3)} dec, ${String(s.parcelCount).padStart(5)} parcels) | Base Cap ${fmtM(s.baseCapitalSavingsUsd)} -> NPC ${fmtM(s.baseNpcSavingsUsd)} | Δ ${fmtM(s.lifecycleMinusCapitalDeltaUsd)} (Sewer ${fmtM(s.sewerBillsDeltaUsd)}, O&M ${fmtM(s.omServiceDeltaUsd)}, Repl ${fmtM(s.replacementDeltaUsd)})`
    );
  }
}

main().catch((err) => {
  console.error('Sensitivity run failed:', err);
  process.exit(1);
});
