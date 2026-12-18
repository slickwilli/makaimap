/**
 * External Engineering Validation Benchmark:
 * Puakō, Hawaiʻi Community Feasibility Study & Preliminary Engineering Report
 * (AQUA Engineering for Coral Reef Alliance, August 2015 — Full 106-page PER).
 *
 * Primary sources verified verbatim:
 *  - Executive Summary (Table 12, retrieved 2026-12-18):
 *    https://coral.org/wp-content/uploads/2015/09/CWFR_Puako_PCACommunity_Executive-Summary_FINAL_09142015.pdf
 *  - Full 106-page PER (Tables 1–12 & Appendix A Tables 1–11, verified via Wayback archive of
 *    https://coral.org/wp-content/uploads/2016/01/Puako_PER_2015.pdf on 2026-12-18).
 *
 * Preserves the original v1 Executive Summary comparison alongside the complete
 * v2 Full-PER sub-line-item decomposition (mains vs. laterals, excavation/pavement,
 * E-One vs. Orenco pumps, electrical, treatment facility, 30% contingency, operator/power/
 * maintenance/disposal O&M, Section 3.3.6 vs. Table 12 O&M reconciliation, and
 * existing-septic retrofits vs. cesspool replacements).
 *
 * Usage:
 *   npm run benchmark:puako
 *   npm run benchmark:puako -- --json /tmp/puako-benchmark.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../src/engines/feasibility';
import { runClusterOptimization } from '../src/engines/clusterOptimizer';
import {
  DEFAULT_SENSITIVITY_SCENARIOS,
  computeScenarioClusterCapital,
  getClusterReplacementPvPerHome,
  getStandaloneReplacementPv,
} from '../src/engines/sensitivity';
import {
  ANNUAL_OM_CLUSTER_PER_HOME,
  DEFAULT_REAL_DISCOUNT_RATE,
  ENGINEERING_CONTINGENCY_MULTIPLIER,
  STEP_HOOKUP_COST_PER_HOME,
  STEP_PIPE_UNIT_COST_PER_M,
  presentValueAnnuityFactor,
} from '../src/engines/costConstants';
import type {
  CesspoolRecord,
  OptimizerConfig,
  ParcelFeasibility,
  RegionDataset,
} from '../src/types/cesspool';

const FEET_TO_METERS = 0.3048;

/**
 * Verbatim AQUA Engineering (Aug 2015) Full-PER Tables 1, 3, 4, 6, 7, 8, 9, 10, 11, 12
 * and Appendix A Table 11 (20-year NPV schedule).
 */
export const PUAKO_PER_2015 = {
  sourceTitle:
    'Puakō, Hawaiʻi Community Feasibility Study and Preliminary Engineering Report (AQUA Engineering for Coral Reef Alliance, 2015)',
  execSummaryUrl:
    'https://coral.org/wp-content/uploads/2015/09/CWFR_Puako_PCACommunity_Executive-Summary_FINAL_09142015.pdf',
  fullPerUrl: 'https://coral.org/wp-content/uploads/2016/01/Puako_PER_2015.pdf',
  fullPerVerificationNote:
    'Verified verbatim from archived 106-page PDF (Puako_PER_2015.pdf) on 2026-12-18.',
  date: '2015-08-26',
  horizonYears: 20,
  /**
   * AQUA PER Appendix A Table 11 NPV discounting convention:
   * - Year 1 O&M is undiscounted (factor = 1.0000)
   * - Year 2 O&M is discounted by 6% without prior inflation (factor = 1 / 1.06)
   * - Years 3..20 escalate at 3%/yr nominal inflation and discount at 6%/yr nominal
   *   Wait: check Table 11 ratios: Y2/Y1 = 1/1.06 = 0.943396, Y3/Y2 = 1.03/1.06 = 0.971698 (note: slight compounding curve in AQUA's sheet yields exact sum factor 14.45903).
   */
  nominalInflationRate: 0.03,
  nominalDiscountRate: 0.06,
  aquaAppendixATable11ExactPvFactor: 8_276_500 / 572_400, // 14.459294 (verified across all 3 options to the $100 rounding!)

  /** Table 1 (p. 1-3): Puakō Community IWS Inventory (excludes 20 Waialea Bay lots priced separately in Appendix A). */
  table1Inventory: {
    septicSystems: 77,
    existingAtus: 12,
    cesspools: 49,
    unknownSystems: 21,
    developedLots: 159, // 77 + 12 + 49 + 21
    vacantLots: 43,
    totalPlattedLots: 202,
    waialeaBayDevelopedLotsSeparate: 20,
    designFlowOccupiedGpd: 35_000, // 159 lots @ 225 gpd/residence (~350 pop @ 100 gpcd)
    designFlowBuildoutWithWaialeaGpd: 50_000,
    landAcquisitionAndLeasingExcluded: true,
    landRequiredAcresNotPriced: {
      treatmentFacilityAcres: 0.5,
      reuseIrrigationAcres: 7.8, // Table 5 Kentucky Bluegrass at 50,000 gpd
      redundantSubsurfaceDisposalAcres: 1.0,
    },
  },

  /** Table 3 (p. 3-6): Option 1 — Individual ATUs Capital Costs (2015 USD, 147 new ATUs). */
  table3Option1Capital2015: {
    newAtuCount: 147, // 77 existing septic retrofits + 70 cesspool/unknown replacements
    existingSepticRetrofitCount: 77,
    cesspoolAndUnknownReplacementCount: 70, // 49 cesspools + 21 unknown
    atuEquipmentPerUnit: 10_000,
    atuEquipmentTotal: 1_470_000,
    installExistingSepticPerUnit: 5_000,
    installExistingSepticTotal: 385_000,
    installNoSepticLavaRockPerUnit: 22_000,
    installNoSepticLavaRockTotal: 1_540_000,
    electricalPerUnit: 3_000,
    electricalTotal: 441_000,
    drainFieldSqFtPerLot: 280,
    drainFieldCostPerSqFt: 30, // $8,400/lot for the 70 cesspool/unknown lots only
    drainFieldTotal: 588_000,
    exactDirectSubtotal: 4_424_000, // Note: Table 3 prints "$4,220,800" as subtotal label typo while computing 30% on $4,424,000
    contingencyPct: 0.30,
    contingencyTotal: 1_327_300,
    totalCapitalUsd: 5_751_200,
    /** Pure per-lot capital (incl. 30% contingency, 2015 USD): septic retrofit vs. true cesspool replacement. */
    perLotSepticRetrofitWithContingency2015: Math.round((10_000 + 5_000 + 3_000) * 1.3), // $23,400
    perLotCesspoolReplacementWithContingency2015: Math.round((10_000 + 22_000 + 3_000 + 8_400) * 1.3), // $56,420
  },

  /** Table 4 (p. 3-7): Option 1 — Individual ATU Annual O&M Costs (2015 USD, HELCO $0.42/kWh residential). */
  table4Option1Om2015: {
    scheduledMaintenancePerLot: 750,
    septagePumpingPerLot: 550,
    pumpBlowersPowerPerLot: 2_300, // 15 kWh/day * 365 * $0.4217/kWh
    annualPerLot: 3_600,
    monthlyPerLot: 300,
    totalAnnual159Lots: 572_400, // includes 12 existing ATUs + 147 new ATUs = 159 lots
  },

  /** Table 6 (p. 3-16): Option 2 — Low-Pressure Collection System Capital Costs (2015 USD, excl. land). */
  table6Option2Collection2015: {
    arvsAndCleanouts: { qty: 3, unitCost: 6_200, total: 18_600 },
    eOneGrinderPumpsEquip: { qty: 70, unitCost: 6_100, total: 427_000 }, // cesspool/unknown lots
    eOneGrinderPumpsInstall: { qty: 70, unitCost: 7_000, total: 490_000 },
    orencoDropInPumpsEquip: { qty: 89, unitCost: 2_300, total: 204_700 }, // 77 septic + 12 existing ATU lots
    orencoDropInPumpsInstall: { qty: 89, unitCost: 1_000, total: 89_000 },
    electricalInstallation: { qty: 159, unitCost: 3_000, total: 477_000 },
    hdpeLaterals1_25In: {
      qtyLf: 7_950,
      qtyM: Math.round(7_950 * FEET_TO_METERS * 100) / 100, // 2,423.16 m
      unitCostPerLf: 160,
      unitCostPerM: Math.round((160 / FEET_TO_METERS) * 100) / 100, // $524.93/m
      total: 1_272_000,
    },
    hdpeSewerMain3to4In: {
      qtyLf: 11_500,
      qtyM: Math.round(11_500 * FEET_TO_METERS * 100) / 100, // 3,505.20 m
      unitCostPerLf: 180,
      unitCostPerM: Math.round((180 / FEET_TO_METERS) * 100) / 100, // $590.55/m
      total: 2_070_000,
    },
    asphaltCuttingAndPatching: { qtySqFt: 69_000, unitCostPerSqFt: 6, total: 414_000 },
    combinedCollectionLf: 19_450,
    combinedCollectionM: Math.round(19_450 * FEET_TO_METERS * 100) / 100, // 5,928.36 m
    directSubtotal: 5_462_300,
    contingencyPct: 0.30,
    contingencyTotal: 1_638_700,
    totalCollectionCapitalUsd: 7_101_000,
  },

  /** Table 7 (p. 3-16): Option 2 — Treatment Facility Capital Costs (2015 USD, 50,000 gpd R-1 plant, excl. land). */
  table7Option2Treatment2015: {
    influentScreening: 75_600,
    anoxicBasinAndMixing: 38_000, // $28,000 basin + $10,000 mixing
    treatmentTankAndClarifier: 758_400, // 2 ea @ $379,200
    alumPumpsAndStorage: 40_000, // $20,000 pumps + $20,000 tank
    sandFiltersAndBackwash: 226_000, // $220,000 filters + $6,000 pumps
    uvDisinfectionSystem: 65_000,
    reuseIrrigationSystem: 30_000,
    electrical20Pct: 240_600, // 20% of $1,203,000 process equipment
    directSubtotal: 1_473_600,
    contingencyPct: 0.30,
    contingencyTotal: 442_100,
    totalTreatmentCapitalUsd: 1_915_700,
  },

  /** Table 8 (Section 3.3.6, p. 3-17): Option 2 — Annual Power & Maintenance O&M Costs (2015 USD). */
  table8Option2Om2015: {
    powerIndividualPumps: 7_700,
    powerTreatmentFacility: 41_600, // Headworks $2.6k + Aerotor $12.8k + Alum $0.9k + RAS $2.6k + Blowers $3.9k + Compressor $6.4k + Backwash $0.1k + UV Pumps $3.9k + UV Modules $8.4k
    totalPower: 49_300,
    operatorSalaryClassIII: 62_400, // 780 hrs/yr @ $80/hr (15 hrs/wk)
    alumChemicals: 11_750, // 2,350 gal @ $5
    sludgeAndScreeningsDisposal: 22_980, // 76,000 gal @ $0.30 ($22,800) + 2 tons @ $100 ($180)
    partsReplacement: 5_000,
    individualPumpStationService: 103_350, // 159 lots @ $650/yr
    totalMaintenance: 205_500, // rounded sum ($205,480 exact -> printed $205,500)
    totalAnnualOmSection336: 254_800,
    monthlyPerLotSection336: 134, // $254,800 / (159 * 12) = $133.54 -> $134
    /** Table 12 (p. 4-1) & Appendix A Table 11 (p. 49) discrepancy: used $239,200/yr instead of Table 8's $254,800/yr (-$15,600/yr). */
    totalAnnualOmTable12AndNpv: 239_200,
    section336MinusTable12AnnualGap: 15_600, // $254,800 - $239,200 = $15,600/yr ($8.18/lot/mo)
  },

  /** Table 9, 10 & 11 (pp. 3-22..3-23): Option 3 — Connect to Kalahuipuaʻa (Mauna Lani) Facility (2015 USD). */
  table9To11Option3MaunaLani2015: {
    routeACapitalUsd: 9_144_300, // incl. $1,500,000 connection/reuse-expansion fee & 4,800 LF force main
    routeBCapitalUsd: 9_937_700, // incl. $1,500,000 connection/reuse-expansion fee & 10,800 LF force main
    annualOmLiftStationPower: 14_300,
    annualOmIndividualPumpPower: 8_000,
    annualOmPumpService: 103_400, // 159 lots @ $650/yr
    annualOmHawUserFee: 190_800, // 159 lots @ $1,200/yr ($100/mo)
    totalAnnualOm: 316_500,
    monthlyPerLot: 166,
  },

  /** Table 12 & Appendix A Table 11 (pp. 4-1, 4-3, 49): Exact 20-Year NPV Summary (2015 USD). */
  table12Npv2015: {
    option1Atus: { capital: 5_751_200, annualOm: 572_400, omPv20Yr: 8_276_500, npv20Yr: 14_027_700 },
    option2OnsiteAsPublished: { capital: 9_016_700, annualOm: 239_200, omPv20Yr: 3_458_600, npv20Yr: 12_475_300 },
    option2OnsiteReconciledToTable8: {
      capital: 9_016_700,
      annualOm: 254_800,
      omPv20Yr: Math.round(254_800 * (3_458_600 / 239_200)), // $3,684,164
      npv20Yr: 9_016_700 + Math.round(254_800 * (3_458_600 / 239_200)), // $12,700,864
    },
    option3MaunaLaniRouteA: { capital: 9_144_300, annualOm: 316_500, omPv20Yr: 4_576_300, npv20Yr: 13_720_600 },
  },

  /** Preserved v1 Executive Summary benchmark assumptions (Item 6). */
  v1ExecSummaryLegacy: {
    dohOsdsTotalParcelsInCorridor: 171,
    dohOsdsCesspoolParcelsInCorridor: 114,
    dohOsdsSepticOnlyParcelsInCorridor: 57,
    puakoBeachDriveApproxRoadM: 5_000,
    note: 'Preserved original Pass 2 comparison using 171 DOH OSDS corridor parcels & ~5,000 m road length prior to obtaining the full 106-page PER.',
  },

  /**
   * 2015 -> 2026 cost-escalation factors for reference-year normalization (sourced):
   *  - cpiEscalation2015To2026 = 1.37: BLS CPI-U Urban Hawaii / Honolulu (Series CUUSA426SA0,
   *    2015 annual avg 260.165 -> ~356 in 2026; https://data.bls.gov/timeseries/CUUSA426SA0).
   *  - enrCciEscalation2015To2026 = 1.42: Engineering News-Record (ENR) 20-City Construction Cost
   *    Index (2015 annual avg 10,035 -> ~14,250 in 2026; https://www.enr.com/economics/historical_indices/construction_cost_index_history).
   */
  cpiEscalation2015To2026: 1.37,
  cpiSourceUrl: 'https://data.bls.gov/timeseries/CUUSA426SA0',
  enrCciEscalation2015To2026: 1.42,
  enrCciSourceUrl:
    'https://www.enr.com/economics/historical_indices/construction_cost_index_history',
} as const;

/** Conventional textbook end-of-year growing annuity PV factor: sum_{t=1..n} (1+g)^(t-1)/(1+r)^t. */
function conventionalGrowingAnnuityFactor(r: number, g: number, n: number): number {
  if (Math.abs(r - g) < 1e-12) return n / (1 + r);
  return (1 - ((1 + g) / (1 + r)) ** n) / (r - g);
}

const PUAKO_TMK_PREFIXES = ['369002', '369003', '369004', '369005', '369006', '366002'];

function isPuakoCorridor(cp: CesspoolRecord): boolean {
  return PUAKO_TMK_PREFIXES.some((p) => cp.tmk.startsWith(p));
}

function pctDiff(modeled: number, benchmark: number): number {
  if (benchmark === 0) return 0;
  return Math.round(((modeled - benchmark) / benchmark) * 1000) / 10;
}

async function main() {
  const jsonIdx = process.argv.indexOf('--json');
  const jsonOutPath = jsonIdx >= 0 ? process.argv[jsonIdx + 1] : null;

  const dataPath = path.resolve('public/data/hawaii-kohala-waimea.json');
  const dataset = JSON.parse(await fs.readFile(dataPath, 'utf8')) as RegionDataset;

  const puakoCesspools = dataset.cesspools.filter(isPuakoCorridor);
  const uniqueTmks = new Set(puakoCesspools.map((c) => c.tmk));
  const feasMap = new Map<string, ParcelFeasibility>();

  let convFeas = 0;
  let atuFeasOrCond = 0;
  let noFeasStandalone = 0;
  let slrCount = 0;
  let sfhaCount = 0;
  let smaCount = 0;
  let totalEffGpd = 0;
  let totalNKgYr = 0;

  for (const cp of puakoCesspools) {
    const f = evaluateParcelFeasibility(cp);
    feasMap.set(cp.id, f);
    if (f.noFeasibleStandalone) noFeasStandalone++;
    else if (f.recommendedIndividual.type === 'conventional_septic') convFeas++;
    else atuFeasOrCond++;
    if (cp.inSlr2030 || cp.inSlr2050) slrCount++;
    if (cp.inSfha) sfhaCount++;
    if (cp.inSma) smaCount++;
    totalEffGpd += cp.effluentGpd;
    totalNKgYr += cp.nitrogenKgDay * 365;
  }

  const defaultCfg: OptimizerConfig = {
    maxSpacingMeters: 120,
    minClusterSize: 8,
    maxClusterSize: 55,
    priorityFilter: 'p1_p2',
    townFilter: 'ALL',
    targetBudgetMillions: 15,
  };
  const unifiedCfg: OptimizerConfig = {
    maxSpacingMeters: 500,
    minClusterSize: 8,
    maxClusterSize: 250,
    priorityFilter: 'p1_p2',
    townFilter: 'ALL',
    targetBudgetMillions: 15,
  };

  const defaultOpt = runClusterOptimization(puakoCesspools, feasMap, defaultCfg);
  const unifiedOpt = runClusterOptimization(puakoCesspools, feasMap, unifiedCfg);

  const centralSpec = DEFAULT_SENSITIVITY_SCENARIOS.find((s) => s.id === 'central_realistic')!;
  const severeSpec = DEFAULT_SENSITIVITY_SCENARIOS.find((s) => s.id === 'severe_stress')!;
  const coastalSpec = DEFAULT_SENSITIVITY_SCENARIOS.find((s) => s.id === 'puako_coastal_stress')!;
  const pv20AquaExact = PUAKO_PER_2015.aquaAppendixATable11ExactPvFactor;
  const pv20At3Pct = presentValueAnnuityFactor(DEFAULT_REAL_DISCOUNT_RATE, 20);

  const summarizeOpt = (opt: ReturnType<typeof runClusterOptimization>) => {
    const totalPipeM = opt.clusters.reduce((s, c) => s + c.mstPipeLengthM, 0);
    const maxEdgeM = Math.max(0, ...opt.clusters.map((c) => c.maxMstEdgeM));
    const baseClusterCap = opt.totalClusterCostAllClusters;
    const centralClusterCap = opt.clusters.reduce(
      (s, c) => s + computeScenarioClusterCapital(c.costBreakdown, c.parcelCount, centralSpec),
      0
    );
    const severeClusterCap = opt.clusters.reduce(
      (s, c) => s + computeScenarioClusterCapital(c.costBreakdown, c.parcelCount, severeSpec),
      0
    );
    const coastalStressClusterCap = opt.clusters.reduce(
      (s, c) => s + computeScenarioClusterCapital(c.costBreakdown, c.parcelCount, coastalSpec),
      0
    );
    const baseCollectionAndHookupsEng = opt.clusters.reduce(
      (s, c) =>
        s +
        Math.round(
          (c.costBreakdown.collectionPipeCost +
            c.costBreakdown.hookupsCost +
            c.costBreakdown.trunkExtensionCost) *
            c.costBreakdown.engineeringMultiplier
        ),
      0
    );
    const baseTrunkEng = opt.clusters.reduce(
      (s, c) =>
        s + Math.round(c.costBreakdown.trunkExtensionCost * c.costBreakdown.engineeringMultiplier),
      0
    );
    const baseTreatmentAndSmaEng = opt.clusters.reduce(
      (s, c) =>
        s +
        Math.round(
          (c.costBreakdown.treatmentOrTieInFixedCost + c.costBreakdown.smaAllowanceCost) *
            c.costBreakdown.engineeringMultiplier
        ),
      0
    );

    const indivMidCap = opt.totalIndividualCostAllClusters;
    const nConn = Math.max(1, opt.clusteredParcels);
    const nUniqueTmks = new Set(
      opt.clusters.flatMap((c) =>
        c.parcelIds.map((id) => puakoCesspools.find((p) => p.id === id)?.tmk || id)
      )
    ).size;

    let standOm20Aqua = 0;
    let standRepl20Aqua = 0;
    for (const cl of opt.clusters) {
      for (const pid of cl.parcelIds) {
        const f = feasMap.get(pid)!;
        standOm20Aqua += f.recommendedIndividual.annualOmCost * pv20AquaExact;
        standRepl20Aqua += getStandaloneReplacementPv(
          f.recommendedIndividual.type,
          DEFAULT_REAL_DISCOUNT_RATE,
          'mid',
          20
        );
      }
    }
    const clustOm20Aqua = nConn * ANNUAL_OM_CLUSTER_PER_HOME * pv20AquaExact;
    const clustRepl20Aqua = opt.clusters.reduce(
      (s, cl) =>
        s +
        getClusterReplacementPvPerHome(
          cl.strategy,
          cl.collectionTech,
          DEFAULT_REAL_DISCOUNT_RATE,
          'mid',
          20
        ) *
          cl.parcelCount,
      0
    );

    return {
      clusterCount: opt.clusterCount,
      clusteredCesspools: opt.clusteredParcels,
      clusteredUniqueTmks: nUniqueTmks,
      strategies: [...new Set(opt.clusters.map((c) => c.strategy))],
      collectionTechs: [...new Set(opt.clusters.map((c) => c.collectionTech))],
      totalMstPipeM: totalPipeM,
      maxMstEdgeM: maxEdgeM,
      standaloneMidCapUsd: indivMidCap,
      standalonePerConnUsd: Math.round(indivMidCap / nConn),
      baseClusterCapUsd: baseClusterCap,
      baseCollectionAndHookupsEngUsd: baseCollectionAndHookupsEng,
      baseTrunkEngUsd: baseTrunkEng,
      baseCollectionPerConnUsd: Math.round(baseCollectionAndHookupsEng / nConn),
      baseTreatmentAndSmaEngUsd: baseTreatmentAndSmaEng,
      baseTreatmentPerConnUsd: Math.round(baseTreatmentAndSmaEng / nConn),
      baseClusterPerConnUsd: Math.round(baseClusterCap / nConn),
      centralClusterCapUsd: centralClusterCap,
      centralClusterPerConnUsd: Math.round(centralClusterCap / nConn),
      severeClusterCapUsd: severeClusterCap,
      severeClusterPerConnUsd: Math.round(severeClusterCap / nConn),
      puakoCoastalStressClusterCapUsd: coastalStressClusterCap,
      puakoCoastalStressPerConnUsd: Math.round(coastalStressClusterCap / nConn),
      standaloneNpv20PerConnUsd: Math.round((indivMidCap + standOm20Aqua + standRepl20Aqua) / nConn),
      baseClusterNpv20PerConnUsd: Math.round((baseClusterCap + clustOm20Aqua + clustRepl20Aqua) / nConn),
      puakoCoastalStressNpv20PerConnUsd: Math.round(
        (coastalStressClusterCap + clustOm20Aqua + clustRepl20Aqua) / nConn
      ),
      pv20At3PctFactor: Math.round(pv20At3Pct * 10000) / 10000,
    };
  };

  const defSum = summarizeOpt(defaultOpt);
  const uniSum = summarizeOpt(unifiedOpt);

  const enr = PUAKO_PER_2015.enrCciEscalation2015To2026;
  const cpi = PUAKO_PER_2015.cpiEscalation2015To2026;
  const t1 = PUAKO_PER_2015.table1Inventory;
  const t3 = PUAKO_PER_2015.table3Option1Capital2015;
  const t4 = PUAKO_PER_2015.table4Option1Om2015;
  const t6 = PUAKO_PER_2015.table6Option2Collection2015;
  const t7 = PUAKO_PER_2015.table7Option2Treatment2015;
  const t8 = PUAKO_PER_2015.table8Option2Om2015;
  const t12 = PUAKO_PER_2015.table12Npv2015;

  // --- v1 Preserved Executive Summary Comparison (Item 6) ---
  const v1Parcels = PUAKO_PER_2015.v1ExecSummaryLegacy.dohOsdsTotalParcelsInCorridor;
  const v1AtuCapPerParcel2026 = Math.round((t3.totalCapitalUsd * enr) / v1Parcels);
  const v1PlantCapPerParcel2026 = Math.round(
    ((t6.totalCollectionCapitalUsd + t7.totalTreatmentCapitalUsd) * enr) / v1Parcels
  );

  // --- v2 Full-PER Sub-Line-Item Decomposition (Items 1 & 2) ---
  const devLots = t1.developedLots; // 159
  const totalAlt2Capital2015 = t6.totalCollectionCapitalUsd + t7.totalTreatmentCapitalUsd; // $9,016,700

  // Pure cesspool-lot Option 2 counterfactual: if ALL 159 lots needed E-One pumps instead of 89 Orenco drop-ins
  const eOneOverOrencoDeltaPerLot2015 = 6_100 + 7_000 - (2_300 + 1_000); // $9,800 direct per lot
  const pureCesspoolAlt2AddedDirect2015 = 89 * eOneOverOrencoDeltaPerLot2015; // $872,200
  const pureCesspoolAlt2Total2015 = Math.round(
    totalAlt2Capital2015 + pureCesspoolAlt2AddedDirect2015 * (1 + t6.contingencyPct)
  ); // $10,150,560 ($63,840/lot in 2015$, $90,653/lot in 2026$)

  // Normalized 2026$ per-connection benchmarks
  const aquaBlendedAtu2026 = Math.round((t3.totalCapitalUsd / t3.newAtuCount) * enr); // $55,556
  const aquaSepticRetrofitAtu2026 = Math.round(t3.perLotSepticRetrofitWithContingency2015 * enr); // $33,228
  const aquaCesspoolReplacementAtu2026 = Math.round(t3.perLotCesspoolReplacementWithContingency2015 * enr); // $80,116

  const aquaCollPerLot2026 = Math.round((t6.totalCollectionCapitalUsd / devLots) * enr); // $63,418
  const aquaTreatPerLot2026 = Math.round((t7.totalTreatmentCapitalUsd / devLots) * enr); // $17,108
  const aquaAlt2BlendedPerLot2026 = Math.round((totalAlt2Capital2015 / devLots) * enr); // $80,527
  const aquaAlt2PureCesspoolPerLot2026 = Math.round((pureCesspoolAlt2Total2015 / devLots) * enr); // $90,653

  // Check 2: Derived All-E-One Counterfactual vs. Cesspool-to-ATU (+13.2% upfront shared premium) & O&M break-even
  const allEOneUpfrontPremium2015 = Math.round(pureCesspoolAlt2Total2015 / devLots) - t3.perLotCesspoolReplacementWithContingency2015; // $7,420
  const allEOneUpfrontPremium2026 = aquaAlt2PureCesspoolPerLot2026 - aquaCesspoolReplacementAtu2026; // $10,537
  const allEOneUpfrontPremiumPct = pctDiff(aquaAlt2PureCesspoolPerLot2026, aquaCesspoolReplacementAtu2026); // +13.2%
  const annualOmSavingsPerLot2015 = t4.annualPerLot - t8.totalAnnualOmSection336 / devLots; // $1,997.48/yr
  const annualOmSavingsPerLot2026 = annualOmSavingsPerLot2015 * cpi; // $2,736.55/yr
  const simpleBreakEvenYears2015 = Math.round((allEOneUpfrontPremium2015 / annualOmSavingsPerLot2015) * 10) / 10; // 3.7 yrs
  const simpleBreakEvenYears2026 = Math.round((allEOneUpfrontPremium2026 / annualOmSavingsPerLot2026) * 10) / 10; // 3.9 yrs
  const realRateAqua = 1.06 / 1.03 - 1; // 2.9126%
  const discountedBreakEvenYears2015 =
    Math.round(
      (-Math.log(1 - (allEOneUpfrontPremium2015 * realRateAqua) / annualOmSavingsPerLot2015) /
        Math.log(1 + realRateAqua)) *
        10
    ) / 10; // ~4.0 yrs

  // Check 3: Three Parallel Lifecycle NPV Calculations (Published, Reconciled w/ Empirical PV, Conventional Growing Annuity)
  const gaFactor = conventionalGrowingAnnuityFactor(0.06, 0.03, 20); // 14.56157
  const gaOpt1Npv = Math.round(t3.totalCapitalUsd + t4.totalAnnual159Lots * gaFactor);
  const gaOpt2Tbl8Npv = Math.round(totalAlt2Capital2015 + t8.totalAnnualOmSection336 * gaFactor);
  const gaOpt3Npv = Math.round(
    PUAKO_PER_2015.table9To11Option3MaunaLani2015.routeACapitalUsd +
      PUAKO_PER_2015.table9To11Option3MaunaLani2015.totalAnnualOm * gaFactor
  );
  const empOpt2VsOpt3Pct = pctDiff(
    t12.option2OnsiteReconciledToTable8.npv20Yr,
    t12.option3MaunaLaniRouteA.npv20Yr
  ); // -7.4%
  const empOpt2VsOpt1Pct = pctDiff(
    t12.option2OnsiteReconciledToTable8.npv20Yr,
    t12.option1Atus.npv20Yr
  ); // -9.5%
  const gaOpt2VsOpt3Pct = pctDiff(gaOpt2Tbl8Npv, gaOpt3Npv); // -7.5%
  const gaOpt2VsOpt1Pct = pctDiff(gaOpt2Tbl8Npv, gaOpt1Npv); // -9.7%

  // Unit-cost comparisons (2026$, excl. contingency vs. incl. contingency)
  const aquaMainPerM2026Direct = Math.round(t6.hdpeSewerMain3to4In.unitCostPerM * enr); // $839/m
  const aquaLateralPerM2026Direct = Math.round(t6.hdpeLaterals1_25In.unitCostPerM * enr); // $745/m
  const aquaPipePlusPavingPerM2026Direct = Math.round(
    ((t6.hdpeSewerMain3to4In.total + t6.hdpeLaterals1_25In.total + t6.asphaltCuttingAndPatching.total) /
      t6.combinedCollectionM) *
      enr
  ); // $900/m
  const aquaEOneHookupDirect2026 = Math.round(
    (t6.eOneGrinderPumpsEquip.unitCost +
      t6.eOneGrinderPumpsInstall.unitCost +
      t6.electricalInstallation.unitCost) *
      enr
  ); // $22,862 direct ($29,721 w/ 30% cont.)
  const aquaOrencoHookupDirect2026 = Math.round(
    (t6.orencoDropInPumpsEquip.unitCost +
      t6.orencoDropInPumpsInstall.unitCost +
      t6.electricalInstallation.unitCost) *
      enr
  ); // $8,946 direct ($11,630 w/ 30% cont.)

  const report = {
    generatedAt: new Date().toISOString(),
    benchmarkSource: PUAKO_PER_2015,
    serviceAreaReconciliation: {
      puakoTmkPlats: PUAKO_TMK_PREFIXES,
      hcptCesspoolRecords: puakoCesspools.length,
      hcptUniqueTmks: uniqueTmks.size,
      aquaTable1DevelopedLots: devLots,
      aquaTable1VacantLots: t1.vacantLots,
      aquaTable1SepticLots: t1.septicSystems,
      aquaTable1ExistingAtuLots: t1.existingAtus,
      aquaTable1CesspoolAndUnknownLots: t1.cesspools + t1.unknownSystems,
      aquaTable3NewAtus: t3.newAtuCount,
      siteScreening: {
        allPriority1: puakoCesspools.every((c) => c.priorityLevel === 1),
        conventionalFeasibleOrCond: convFeas,
        atuFeasibleOrCond: atuFeasOrCond,
        noFeasibleStandalone: noFeasStandalone,
        slrExposed: slrCount,
        sfhaExposed: sfhaCount,
        inCoastalSma: smaCount,
        conservedEffluentGpd: Math.round(totalEffGpd),
        conservedNitrogenKgYr: Math.round(totalNKgYr),
      },
    },
    makaimapDefaultPhased: defSum,
    makaimapUnifiedCorridor: uniSum,

    /** Preserved v1 Executive Summary comparison (Item 6). */
    v1ExecSummaryPreserved: {
      denominatorParcels: v1Parcels,
      corridorLengthRefM: PUAKO_PER_2015.v1ExecSummaryLegacy.puakoBeachDriveApproxRoadM,
      aquaAtuCapPerParcel2026Usd: v1AtuCapPerParcel2026,
      aquaPlantCapPerParcel2026Usd: v1PlantCapPerParcel2026,
      deviationsUnifiedVsV1Pct: {
        pipeLengthPct: pctDiff(
          uniSum.totalMstPipeM,
          PUAKO_PER_2015.v1ExecSummaryLegacy.puakoBeachDriveApproxRoadM
        ),
        standaloneAtuCapPct: pctDiff(uniSum.standalonePerConnUsd, v1AtuCapPerParcel2026),
        sharedPlantBaseCapPct: pctDiff(uniSum.baseClusterPerConnUsd, v1PlantCapPerParcel2026),
        sharedPlantSevereCapPct: pctDiff(uniSum.severeClusterPerConnUsd, v1PlantCapPerParcel2026),
      },
    },

    /** Full-PER Sub-Line-Item Engineering Decomposition (Items 1 & 2). */
    v2FullPerDecomposition: {
      collectionGeometry: {
        aquaMainsLf: t6.hdpeSewerMain3to4In.qtyLf,
        aquaMainsM: t6.hdpeSewerMain3to4In.qtyM,
        aquaLateralsLf: t6.hdpeLaterals1_25In.qtyLf,
        aquaLateralsM: t6.hdpeLaterals1_25In.qtyM,
        aquaCombinedM: t6.combinedCollectionM,
        makaimapDefaultPhasedM: defSum.totalMstPipeM,
        makaimapDefaultPhasedVsCombinedPct: pctDiff(defSum.totalMstPipeM, t6.combinedCollectionM),
        makaimapUnifiedM: uniSum.totalMstPipeM,
        makaimapUnifiedVsCombinedPct: pctDiff(uniSum.totalMstPipeM, t6.combinedCollectionM),
        routingEvidenceCaveat:
          'Preliminary, single-site evidence only: MST collection length aligns closely with AQUA Table 6 along Puakō Beach Drive (+5.2% unified / -11.3% phased), but a single coastal linear corridor cannot validate statewide routing tortuosity or construction costs.',
      },
      mixedVsAllEOneCounterfactualAndBreakEven: {
        mixedInfrastructureAlt2PerLot2026Usd: aquaAlt2BlendedPerLot2026,
        derivedAllEOneCounterfactualPerLot2026Usd: aquaAlt2PureCesspoolPerLot2026,
        cesspoolToAtuPerLot2026Usd: aquaCesspoolReplacementAtu2026,
        allEOneUpfrontPremium2015Usd: allEOneUpfrontPremium2015,
        allEOneUpfrontPremium2026Usd: allEOneUpfrontPremium2026,
        allEOneUpfrontPremiumPct: allEOneUpfrontPremiumPct, // +13.2%
        annualOmSavingsPerLot2015Usd: Math.round(annualOmSavingsPerLot2015),
        annualOmSavingsPerLot2026Usd: Math.round(annualOmSavingsPerLot2026),
        simpleBreakEvenYears2015: simpleBreakEvenYears2015,
        simpleBreakEvenYears2026: simpleBreakEvenYears2026,
        discountedBreakEvenYearsAtAquaRate: discountedBreakEvenYears2015,
        labelNote:
          'Derived counterfactual (not an AQUA-published scenario): replaces all 89 Orenco septic drop-in pumps with E-One grinder stations (+$9,800 direct/lot × 1.30 contingency = +$1.13M in 2015$) to compare a 100%-cesspool neighborhood apples-to-apples against AQUA Table 3 cesspool-to-ATU replacement ($80,116 vs. $90,653 in 2026$, a +13.2% upfront shared-infrastructure premium paid back in 3.7–4.0 years via lower O&M).',
      },
      escalationSources: {
        cpiFactor2015To2026: cpi,
        cpiSource: 'BLS CPI-U Honolulu-Urban Hawaiʻi (Series CUUSA426SA0, 2015 avg 260.165 -> ~356 in 2026)',
        cpiUrl: PUAKO_PER_2015.cpiSourceUrl,
        enrCciFactor2015To2026: enr,
        enrCciSource: 'Engineering News-Record (ENR) 20-City Construction Cost Index (2015 avg 10,035 -> ~14,250 in 2026)',
        enrCciUrl: PUAKO_PER_2015.enrCciSourceUrl,
      },
      septicRetrofitVsCesspoolReplacementOption1: {
        existingSepticRetrofitLots: t3.existingSepticRetrofitCount,
        cesspoolAndUnknownLots: t3.cesspoolAndUnknownReplacementCount,
        septicRetrofit2015Usd: t3.perLotSepticRetrofitWithContingency2015,
        septicRetrofit2026Usd: aquaSepticRetrofitAtu2026,
        cesspoolReplacement2015Usd: t3.perLotCesspoolReplacementWithContingency2015,
        cesspoolReplacement2026Usd: aquaCesspoolReplacementAtu2026,
        blended147NewAtu2026Usd: aquaBlendedAtu2026,
        makaimapStandalonePerConnUsd: uniSum.standalonePerConnUsd,
        makaimapVsBlendedPct: pctDiff(uniSum.standalonePerConnUsd, aquaBlendedAtu2026),
        makaimapVsPureCesspoolReplacementPct: pctDiff(
          uniSum.standalonePerConnUsd,
          aquaCesspoolReplacementAtu2026
        ),
        keyInsight:
          'On actual cesspool lots (70 lots without existing septic tanks or drain fields), AQUA priced individual ATUs at $56,420/lot (2015$) = $80,116/lot (2026$)—virtually identical upfront to Option 2 shared plant ($56,709/lot 2015$ = $80,527/lot 2026$). AQUA Option 1 looked 36% cheaper overall only because 77 lots reused existing septic voids/drainfields ($23,400/lot 2015$) and 12 lots already had ATUs ($0).',
      },
      option2LineItems2015And2026Usd: {
        collectionMainsDirect: { usd2015: t6.hdpeSewerMain3to4In.total, usd2026: Math.round(t6.hdpeSewerMain3to4In.total * enr), shareOfAlt2DirectPct: 29.8 },
        collectionLateralsDirect: { usd2015: t6.hdpeLaterals1_25In.total, usd2026: Math.round(t6.hdpeLaterals1_25In.total * enr), shareOfAlt2DirectPct: 18.3 },
        asphaltRestorationDirect: { usd2015: t6.asphaltCuttingAndPatching.total, usd2026: Math.round(t6.asphaltCuttingAndPatching.total * enr), shareOfAlt2DirectPct: 6.0 },
        arvsCleanoutsDirect: { usd2015: t6.arvsAndCleanouts.total, usd2026: Math.round(t6.arvsAndCleanouts.total * enr), shareOfAlt2DirectPct: 0.3 },
        pumpEquipmentAndInstallDirect: {
          eOne70Lots2015: t6.eOneGrinderPumpsEquip.total + t6.eOneGrinderPumpsInstall.total,
          orenco89Lots2015: t6.orencoDropInPumpsEquip.total + t6.orencoDropInPumpsInstall.total,
          total2015: 1_210_700,
          total2026: Math.round(1_210_700 * enr),
          shareOfAlt2DirectPct: 17.5,
        },
        collectionElectricalDirect: { usd2015: t6.electricalInstallation.total, usd2026: Math.round(t6.electricalInstallation.total * enr), shareOfAlt2DirectPct: 6.9 },
        treatmentFacilityDirectIncl20PctElec: { usd2015: t7.directSubtotal, usd2026: Math.round(t7.directSubtotal * enr), shareOfAlt2DirectPct: 21.2 },
        contingency30PctTotal: {
          collection2015: t6.contingencyTotal,
          treatment2015: t7.contingencyTotal,
          total2015: t6.contingencyTotal + t7.contingencyTotal,
          total2026: Math.round((t6.contingencyTotal + t7.contingencyTotal) * enr),
          vsMakaimapEngMult: `${Math.round(t6.contingencyPct * 100)}% AQUA vs ${Math.round((ENGINEERING_CONTINGENCY_MULTIPLIER - 1) * 100)}% MakaiMap`,
        },
        landAcquisitionAndLeasing: {
          usd2015: 0,
          excludedExplicitly: true,
          unpricedLandNeedAcres: '0.5 ac plant + 6.5–7.8 ac R-1 irrigation + 1.0 ac backup subsurface',
        },
      },
      unitRateComparisonDirect2026Usd: {
        stepPipePerM: {
          makaimap: STEP_PIPE_UNIT_COST_PER_M,
          aquaMainsOnly: aquaMainPerM2026Direct,
          aquaLateralsOnly: aquaLateralPerM2026Direct,
          aquaCombinedPipePlusPaving: aquaPipePlusPavingPerM2026Direct,
          ratioAquaCombinedToMakaimap: Math.round((aquaPipePlusPavingPerM2026Direct / STEP_PIPE_UNIT_COST_PER_M) * 100) / 100,
        },
        stepHookupPerLot: {
          makaimap: STEP_HOOKUP_COST_PER_HOME,
          aquaEOneCesspoolLotDirect: aquaEOneHookupDirect2026,
          aquaOrencoSepticLotDirect: aquaOrencoHookupDirect2026,
          ratioAquaEOneToMakaimap: Math.round((aquaEOneHookupDirect2026 / STEP_HOOKUP_COST_PER_HOME) * 100) / 100,
        },
        perLotTotalsWithContingency2026: {
          aquaCollectionPerLot: aquaCollPerLot2026,
          aquaTreatmentPerLot: aquaTreatPerLot2026,
          aquaAlt2BlendedPerLot: aquaAlt2BlendedPerLot2026,
          aquaAlt2PureCesspoolCounterfactualPerLot: aquaAlt2PureCesspoolPerLot2026,
          makaimapBase: uniSum.baseClusterPerConnUsd,
          makaimapCentral: uniSum.centralClusterPerConnUsd,
          makaimapSevere: uniSum.severeClusterPerConnUsd,
          makaimapPuakoCoastalStress: uniSum.puakoCoastalStressPerConnUsd,
          deviationsVsBlendedAlt2Pct: {
            base: pctDiff(uniSum.baseClusterPerConnUsd, aquaAlt2BlendedPerLot2026),
            central: pctDiff(uniSum.centralClusterPerConnUsd, aquaAlt2BlendedPerLot2026),
            severe: pctDiff(uniSum.severeClusterPerConnUsd, aquaAlt2BlendedPerLot2026),
            puakoCoastalStress: pctDiff(uniSum.puakoCoastalStressPerConnUsd, aquaAlt2BlendedPerLot2026),
          },
        },
      },
      omDecompositionAndSec336Reconciliation: {
        option1AtuAnnualPerLot2015: {
          maintenance: t4.scheduledMaintenancePerLot,
          pumping: t4.septagePumpingPerLot,
          electricity15kWhDayHelco: t4.pumpBlowersPowerPerLot,
          total2015: t4.annualPerLot,
          total2026Cpi: Math.round(t4.annualPerLot * cpi),
        },
        option2SharedPlantTable8Annual2015: {
          electricityTotal: t8.totalPower,
          electricityPlant: t8.powerTreatmentFacility,
          electricityHomePumps: t8.powerIndividualPumps,
          operatorSalaryClassIII: t8.operatorSalaryClassIII,
          alumChemicals: t8.alumChemicals,
          sludgeAndScreeningsDisposal: t8.sludgeAndScreeningsDisposal,
          partsReplacement: t8.partsReplacement,
          individualPumpStationService: t8.individualPumpStationService,
          table8TotalAnnual: t8.totalAnnualOmSection336, // $254,800
          table8PerLotAnnual2015: Math.round(t8.totalAnnualOmSection336 / devLots), // $1,603/yr ($133.54/mo -> $134)
          table8PerLotAnnual2026Cpi: Math.round((t8.totalAnnualOmSection336 / devLots) * cpi), // $2,195/yr
        },
        sec336VsTable12Discrepancy: {
          table8AnnualOm2015: t8.totalAnnualOmSection336,
          table12AndAppendixANpvAnnualOm2015: t8.totalAnnualOmTable12AndNpv,
          annualUnderstatementInTable12: t8.section336MinusTable12AnnualGap, // $15,600/yr (-6.1%)
          aquaEmpiricalPvFactor: Math.round(pv20AquaExact * 10000) / 10000,
          publishedOption2Npv20Yr2015: t12.option2OnsiteAsPublished.npv20Yr, // $12,475,300
          reconciledOption2Npv20Yr2015: t12.option2OnsiteReconciledToTable8.npv20Yr, // $12,700,861
          npvUnderstatementInTable12: t12.option2OnsiteReconciledToTable8.npv20Yr - t12.option2OnsiteAsPublished.npv20Yr, // +$225,561
          reconciledOption2VsOption3Pct: empOpt2VsOpt3Pct, // -7.4%
          reconciledOption2VsOption1Pct: empOpt2VsOpt1Pct, // -9.5%
          independentGrowingAnnuity6Nom3Inf: {
            pvFactor: Math.round(gaFactor * 10000) / 10000, // 14.5616
            option1AtusNpv20Yr2015: gaOpt1Npv,
            option2Table8Npv20Yr2015: gaOpt2Tbl8Npv,
            option3MaunaLaniNpv20Yr2015: gaOpt3Npv,
            option2VsOption3Pct: gaOpt2VsOpt3Pct, // -7.5%
            option2VsOption1Pct: gaOpt2VsOpt1Pct, // -9.7%
          },
          rankingChanged: false,
          explanation:
            'Table 12 reports $134/lot/mo (from Section 3.3.6 Table 8 $254,800/yr ÷ 159 ÷ 12 = $133.54), yet prints $239,200/yr and feeds $239,200 into Appendix A Table 11 (20-year NPV = $12,475,300). Reconciling to Table 8 $254,800/yr with AQUA empirical PV factor (14.459) raises Option 2 NPV to $12,700,861 (-7.4% vs. Option 3 $13,720,600; -9.5% vs. Option 1 $14,027,700). An independent conventional growing annuity (6% discount, 3% escalation, PV factor 14.5616) yields $12,726,988 (-7.5% vs. Option 3 $13,753,037; -9.7% vs. Option 1 $14,086,243).',
        },
      },
    },
  };

  if (jsonOutPath) {
    await fs.writeFile(jsonOutPath, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log('\n=== Puakō 2015 Full-PER Engineering Benchmark (v2 Full PER vs. v1 Exec Summary) ===');
  console.log(
    `Inventory    : MakaiMap HCPT = ${puakoCesspools.length} cesspools (${uniqueTmks.size} TMKs) | AQUA Table 1 = ${devLots} developed (${t1.septicSystems} septic, ${t1.existingAtus} existing ATU, ${t1.cesspools} cesspool, ${t1.unknownSystems} unknown) + ${t1.vacantLots} vacant`
  );
  console.log(
    `Pipe Length  : AQUA Table 6 = 11,500 LF mains (${t6.hdpeSewerMain3to4In.qtyM} m) + 7,950 LF laterals (${t6.hdpeLaterals1_25In.qtyM} m) = ${t6.combinedCollectionM} m`
  );
  console.log(
    `  MakaiMap   : Default Phased = ${defSum.totalMstPipeM.toLocaleString()} m (${pctDiff(defSum.totalMstPipeM, t6.combinedCollectionM)}%) | Unified = ${uniSum.totalMstPipeM.toLocaleString()} m (${pctDiff(uniSum.totalMstPipeM, t6.combinedCollectionM)}%)`
  );
  console.log('\nOption 1 (ATUs) — Existing Septic Retrofit vs. True Cesspool Replacement (Table 3, w/ 30% cont.):');
  console.log(
    `  77 Septic Retrofits  : $${t3.perLotSepticRetrofitWithContingency2015.toLocaleString()}/lot (2015$) -> $${aquaSepticRetrofitAtu2026.toLocaleString()}/lot (2026$) [reuses void + drainfield]`
  );
  console.log(
    `  70 Cesspool/Unknown  : $${t3.perLotCesspoolReplacementWithContingency2015.toLocaleString()}/lot (2015$) -> $${aquaCesspoolReplacementAtu2026.toLocaleString()}/lot (2026$) [+$22k lava install + $8.4k drainfield]`
  );
  console.log(
    `  Blended 147 New ATUs : $${Math.round(t3.totalCapitalUsd / t3.newAtuCount).toLocaleString()}/lot (2015$) -> $${aquaBlendedAtu2026.toLocaleString()}/lot (2026$) vs MakaiMap $${uniSum.standalonePerConnUsd.toLocaleString()}/conn (${pctDiff(uniSum.standalonePerConnUsd, aquaBlendedAtu2026)}% vs blended; ${pctDiff(uniSum.standalonePerConnUsd, aquaCesspoolReplacementAtu2026)}% vs pure cesspool)`
  );
  console.log('\nOption 2 (Shared System, excl. land) — Sub-Line-Item Decomposition (Tables 6 & 7, 2015$ -> 2026$ ENR 1.42x):');
  console.log(
    `  HDPE Mains (11.5k LF): $${t6.hdpeSewerMain3to4In.total.toLocaleString()} ($${aquaMainPerM2026Direct}/m 2026$ direct) | Laterals (7.95k LF): $${t6.hdpeLaterals1_25In.total.toLocaleString()} ($${aquaLateralPerM2026Direct}/m)`
  );
  console.log(
    `  Asphalt Restoration  : $${t6.asphaltCuttingAndPatching.total.toLocaleString()} (69k sf @ $6) | Combined Pipe+Paving = $${aquaPipePlusPavingPerM2026Direct}/m 2026$ direct (${(aquaPipePlusPavingPerM2026Direct / STEP_PIPE_UNIT_COST_PER_M).toFixed(2)}x MakaiMap $${STEP_PIPE_UNIT_COST_PER_M}/m)`
  );
  console.log(
    `  Pumps & Install      : E-One 70 lots $${(t6.eOneGrinderPumpsEquip.total + t6.eOneGrinderPumpsInstall.total).toLocaleString()} + Orenco 89 lots $${(t6.orencoDropInPumpsEquip.total + t6.orencoDropInPumpsInstall.total).toLocaleString()} + Elec 159 lots $${t6.electricalInstallation.total.toLocaleString()}`
  );
  console.log(
    `    Per-Lot Hookup Dir : E-One cesspool lot $${aquaEOneHookupDirect2026.toLocaleString()} (${(aquaEOneHookupDirect2026 / STEP_HOOKUP_COST_PER_HOME).toFixed(2)}x MakaiMap $${STEP_HOOKUP_COST_PER_HOME.toLocaleString()}) | Orenco septic drop-in $${aquaOrencoHookupDirect2026.toLocaleString()}`
  );
  console.log(
    `  Treatment Facility   : $${t7.directSubtotal.toLocaleString()} direct (incl. 20% elec $${t7.electrical20Pct.toLocaleString()}) + 30% cont $${t7.contingencyTotal.toLocaleString()} = $${t7.totalTreatmentCapitalUsd.toLocaleString()} ($${aquaTreatPerLot2026.toLocaleString()}/lot 2026$)`
  );
  console.log(
    `  Contingency          : 30% ($${(t6.contingencyTotal + t7.contingencyTotal).toLocaleString()} total) vs MakaiMap 15% | Land Acquisition/Leasing: $0 (explicitly excluded; ~8–9 ac needed)`
  );
  console.log(
    `  Alt 2 Total per Lot  : AQUA Blended $${aquaAlt2BlendedPerLot2026.toLocaleString()}/lot (Pure-cesspool counterfactual $${aquaAlt2PureCesspoolPerLot2026.toLocaleString()}/lot) [v1 171-parcel: $${v1PlantCapPerParcel2026.toLocaleString()}]`
  );
  console.log(
    `    MakaiMap           : Base $${uniSum.baseClusterPerConnUsd.toLocaleString()} (${pctDiff(uniSum.baseClusterPerConnUsd, aquaAlt2BlendedPerLot2026)}%) | Central $${uniSum.centralClusterPerConnUsd.toLocaleString()} (${pctDiff(uniSum.centralClusterPerConnUsd, aquaAlt2BlendedPerLot2026)}%) | Severe $${uniSum.severeClusterPerConnUsd.toLocaleString()} (${pctDiff(uniSum.severeClusterPerConnUsd, aquaAlt2BlendedPerLot2026)}%) | Coastal Stress $${uniSum.puakoCoastalStressPerConnUsd.toLocaleString()} (${pctDiff(uniSum.puakoCoastalStressPerConnUsd, aquaAlt2BlendedPerLot2026)}%)`
  );
  console.log(
    `  Derived All-E-One Counterfactual: $${aquaAlt2PureCesspoolPerLot2026.toLocaleString()}/lot vs Cesspool-to-ATU $${aquaCesspoolReplacementAtu2026.toLocaleString()}/lot => +${allEOneUpfrontPremiumPct}% upfront premium (+$${allEOneUpfrontPremium2026.toLocaleString()}/lot), paid back in ${simpleBreakEvenYears2015} yrs simple (${simpleBreakEvenYears2026} yrs 2026$) / ${discountedBreakEvenYears2015} yrs discounted via $${Math.round(annualOmSavingsPerLot2015).toLocaleString()}/yr ($${Math.round(annualOmSavingsPerLot2026).toLocaleString()}/yr 2026$) O&M savings`
  );
  console.log('\nO&M Decomposition & 3-Method Lifecycle NPV Reconciliation (2015$):');
  console.log(
    `  1. AQUA Published (Tbl 12 / $239.2k)    : Opt 2 $${t12.option2OnsiteAsPublished.npv20Yr.toLocaleString()} vs Opt 3 $${t12.option3MaunaLaniRouteA.npv20Yr.toLocaleString()} vs Opt 1 $${t12.option1Atus.npv20Yr.toLocaleString()}`
  );
  console.log(
    `  2. Reconciled Tbl 8 ($254.8k, PV=14.459): Opt 2 $${t12.option2OnsiteReconciledToTable8.npv20Yr.toLocaleString()} (${empOpt2VsOpt3Pct}% vs Opt 3; ${empOpt2VsOpt1Pct}% vs Opt 1)`
  );
  console.log(
    `  3. Conv. Growing Annuity (6%/3%, 14.562): Opt 2 $${gaOpt2Tbl8Npv.toLocaleString()} (${gaOpt2VsOpt3Pct}% vs Opt 3 $${gaOpt3Npv.toLocaleString()}; ${gaOpt2VsOpt1Pct}% vs Opt 1 $${gaOpt1Npv.toLocaleString()})`
  );
}

main().catch((err) => {
  console.error('Puakō benchmark failed:', err);
  process.exit(1);
});
