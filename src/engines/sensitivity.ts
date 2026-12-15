import type {
  CesspoolRecord,
  ClusterCostBreakdown,
  ClusterRobustnessTier,
  ClusterStrategy,
  ClusterZone,
  CollectionTech,
  HawaiiCounty,
  ParcelFeasibility,
  SystemType,
} from '../types/cesspool';
import {
  ANNUAL_OM_CLUSTER_PER_HOME,
  ANNUAL_OM_CONVENTIONAL_SEPTIC,
  ASSUMED_ANNUAL_INFLATION_RATE,
  BASE_ROUTING_TORTUOSITY_FACTOR,
  CENTRAL_LAND_RME_ADDER_PER_HOME,
  CLUSTER_OM_ANNUAL_BY_CASE,
  COUNTY_SEWER_SCHEDULES,
  DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
  DEFAULT_REAL_DISCOUNT_RATE,
  DEFAULT_SEWER_USAGE_BENCHMARK,
  LIFECYCLE_HORIZON_YEARS,
  MODERATE_LAND_RME_ADDER_PER_HOME,
  MONTE_CARLO_DISTRIBUTIONS,
  MONTE_CARLO_DRAWS,
  MONTE_CARLO_SEED,
  POST_SCHEDULE_REAL_ESCALATION_RATES,
  REPLACEMENT_SCHEDULES_BY_CASE,
  SENSITIVITY_DISCOUNT_RATES,
  SEVERE_LAND_RME_ADDER_PER_HOME,
  SEWER_TRUNK_TORTUOSITY_FACTOR,
  SEWER_USAGE_BENCHMARKS_KGAL,
  computeMonthlySewerBillUsd,
  computeSewerUtilityPvPerHome,
  countyFromTmk,
  getCountyAnnualSewerUtility,
  presentValueAnnuityFactor,
  presentValueReplacementSchedule,
  type ClusterOmCaseId,
  type ReplacementCaseId,
  type SewerRatePathId,
  type SewerUsageBenchmarkId,
  type TriangularRange,
} from './costConstants';

export type SensitivityScenarioKind = 'corner' | 'central' | 'symmetric';

export interface SensitivityScenarioSpec {
  id: string;
  label: string;
  scenarioKind: SensitivityScenarioKind;
  standaloneMode: 'low' | 'mid' | 'high' | 'all_conventional_mid';
  standaloneInflationMult: number;
  tortuosityFactor: number;
  /** Optional override for trunk tortuosity; defaults to tortuosityFactor when omitted (except base/scaling checks where trunk stays at its 1.15 base). */
  trunkTortuosityFactor?: number;
  pipeUnitCostMult: number;
  nonPipeCostMult: number;
  clusterInflationMult: number;
  governanceLandAdderPerHome: number;
  notes: string;
}

export interface LifecycleNpcMetrics {
  discountRate: number;
  horizonYears: number;
  standaloneNpcUsd: number;
  clusterNpcUsd: number;
  savingsNpcUsd: number;
  savingsNpcPct: number;
  standaloneAvgPerHomeNpcUsd: number;
  clusterAvgPerHomeNpcUsd: number;
  positiveSavingsClusterCount: number;
}

export interface SensitivityScenarioResult {
  id: string;
  label: string;
  scenarioKind: SensitivityScenarioKind;
  standaloneMode: SensitivityScenarioSpec['standaloneMode'];
  standaloneInflationMult: number;
  tortuosityFactor: number;
  trunkTortuosityFactor: number;
  pipeUnitCostMult: number;
  nonPipeCostMult: number;
  clusterInflationMult: number;
  governanceLandAdderPerHome: number;
  standaloneTotalUsd: number;
  clusterTotalUsd: number;
  savingsUsd: number;
  savingsPct: number;
  standaloneAvgPerHomeUsd: number;
  clusterAvgPerHomeUsd: number;
  positiveSavingsClusterCount: number;
  lifecycleByDiscountRate: LifecycleNpcMetrics[];
  notes: string;
}

export interface MonteCarloMetricSummary {
  medianSavingsUsd: number;
  p10SavingsUsd: number;
  p90SavingsUsd: number;
  positiveSavingsDrawSharePct: number;
}

export interface MonteCarloSummary {
  seed: number;
  draws: number;
  horizonYears: number;
  distributions: typeof MONTE_CARLO_DISTRIBUTIONS;
  capitalSavings: MonteCarloMetricSummary;
  lifecycleSavingsByDiscountRate: Array<
    MonteCarloMetricSummary & { discountRate: number }
  >;
}

export interface LifecycleDeltaBreakdown {
  /** Total (Lifecycle NPC savings - Capital savings); equals sewerBillsDeltaUsd + omServiceDeltaUsd + replacementDeltaUsd. */
  lifecycleMinusCapitalDeltaUsd: number;
  /** Standalone direct sewer PV minus cluster sewer-extension bills PV. */
  sewerBillsDeltaUsd: number;
  /** Standalone non-sewer O&M PV (ATU + septic) minus decentralized cluster O&M PV. */
  omServiceDeltaUsd: number;
  /** Standalone equipment replacement PV minus cluster equipment replacement PV. */
  replacementDeltaUsd: number;
}

export interface LifecycleMatrixRow extends LifecycleDeltaBreakdown {
  ratePath: SewerRatePathId;
  ratePathLabel: string;
  replacementCase: ReplacementCaseId;
  usageBenchmark: SewerUsageBenchmarkId;
  postScheduleRealEscalation: number;
  discountRate: number;
  baseMidpointCapitalSavingsUsd: number;
  baseMidpointNpcSavingsUsd: number;
  centralBenchmarkCapitalSavingsUsd: number;
  centralBenchmarkNpcSavingsUsd: number;
}

export interface LifecycleSliceBreakdown extends LifecycleDeltaBreakdown {
  key: string;
  label: string;
  ratePath: SewerRatePathId;
  clusterCount: number;
  sewerExtClusterCount: number;
  decentralizedClusterCount: number;
  parcelCount: number;
  baseCapitalSavingsUsd: number;
  baseNpcSavingsUsd: number;
  centralCapitalSavingsUsd: number;
  centralNpcSavingsUsd: number;
}

export interface ClusterOmSensitivityRow extends LifecycleDeltaBreakdown {
  ratePath: SewerRatePathId;
  clusterOmCase: ClusterOmCaseId;
  clusterAnnualOmPerHomeUsd: number;
  baseMidpointNpcSavingsUsd: number;
  centralBenchmarkNpcSavingsUsd: number;
  /** Decentralized-only (753 clusters) lifecycle-minus-capital delta at this cluster O&M rate. */
  decentralizedOnlyDeltaUsd: number;
}

export interface LifecycleSensitivityAnalysis {
  discountRate: number;
  horizonYears: number;
  assumedAnnualInflationRate: number;
  defaultUsageBenchmark: SewerUsageBenchmarkId;
  defaultUsageKgalPerMo: number;
  defaultRatePath: SewerRatePathId;
  defaultReplacementCase: ReplacementCaseId;
  defaultClusterOmCase: ClusterOmCaseId;
  defaultPostScheduleRealEscalation: number;
  costPerspectiveNote: string;
  countyYear1MonthlyBillsUsd: Record<
    HawaiiCounty,
    { low4Kgal: number; median6Kgal: number; high9Kgal: number; sourceUrl: string; retrievedDate: string }
  >;
  /** Item 5 core matrix: flat_rates / scheduled_escalation / scheduled_with_bill183 × low / mid / high replacement at 3% (median 6 kgal, 0% post-schedule real esc, mid cluster O&M $360/yr). */
  matrixAt3Pct: LifecycleMatrixRow[];
  /** Decentralized cluster O&M sensitivity: low ($300/yr), mid ($360/yr), high ($600/yr) at 3% (mid replacement, 6 kgal median). */
  clusterOmRowsAt3Pct: ClusterOmSensitivityRow[];
  /** Low (4 kgal), median (6 kgal), high (9 kgal) usage benchmark sensitivity at 3% (mid replacement). */
  usageBenchmarkRowsAt3Pct: LifecycleMatrixRow[];
  /** Post-schedule real escalation (0%, 1%, 2%) sensitivity at 3% (mid replacement, median 6 kgal). */
  postScheduleEscalationRowsAt3Pct: LifecycleMatrixRow[];
  /** Split by cluster strategy (sewer_extension vs decentralized_cluster) for scheduled_escalation and scheduled_with_bill183 (mid replacement, 6 kgal, 3%). */
  byClusterTypeAt3Pct: LifecycleSliceBreakdown[];
  /** Sewer-extension evidence split: mapped county mains (283 clusters: Honolulu, Maui, Hawaiʻi) vs. Kauaʻi WWTP-proximity fallback (59 clusters, no published mains). */
  sewerExtEvidenceSplitAt3Pct: LifecycleSliceBreakdown[];
  /** Split by county (Honolulu, Maui, Kauai, Hawaii) for scheduled_escalation and scheduled_with_bill183 (mid replacement, 6 kgal, 3%). */
  byCountyAt3Pct: LifecycleSliceBreakdown[];
  /** Min..max range across the core 3x3 Item 5 matrix (flat / adopted / Bill 183 × low / high replacement) and full O&M + rate + replacement range. */
  coreRangeAt3Pct: {
    baseMidpointNpcMinUsd: number;
    baseMidpointNpcMaxUsd: number;
    centralBenchmarkNpcMinUsd: number;
    centralBenchmarkNpcMaxUsd: number;
    /** Extended min..max including low ($300/yr) to high ($600/yr) decentralized cluster O&M. */
    withClusterOmBaseNpcMinUsd: number;
    withClusterOmBaseNpcMaxUsd: number;
    withClusterOmCentralNpcMinUsd: number;
    withClusterOmCentralNpcMaxUsd: number;
    replacementDeltaLowUsd: number;
    replacementDeltaMidUsd: number;
    replacementDeltaHighUsd: number;
    /** Statewide NPC delta if Kauaʻi's 59 unmapped-main WWTP-fallback clusters use decentralized O&M/replacements instead of municipal sewer bills. */
    kauaiFallbackReclassifiedDeltaUsd: number;
  };
}

export interface StatewideSensitivitySummary {
  clusteredParcels: number;
  clusterCount: number;
  horizonYears: number;
  defaultRealDiscountRate: number;
  standaloneBaselineSplit: {
    conventionalSeptic: number;
    conventionalSepticPct: number;
    atu: number;
    atuPct: number;
    directSewer: number;
    directSewerPct: number;
  };
  robustnessCounts: Record<ClusterRobustnessTier, number>;
  scenarios: SensitivityScenarioResult[];
  monteCarlo: MonteCarloSummary;
  lifecycleAnalysis: LifecycleSensitivityAnalysis;
}

export const SEWER_RATE_PATH_LABELS: Record<SewerRatePathId, string> = {
  flat_rates: 'Flat FY2027 Rates (0% real)',
  scheduled_escalation: 'Adopted Multi-Year Schedules (2.5% CPI defl.)',
  scheduled_with_bill183: 'Adopted Schedules + Proposed Hawaiʻi Co. Bill 183',
};

export const DEFAULT_SENSITIVITY_SCENARIOS: SensitivityScenarioSpec[] = [
  {
    id: 'severe_stress',
    label: 'Severe Routing + Land/RME Stress',
    scenarioKind: 'corner',
    standaloneMode: 'low',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.45,
    trunkTortuosityFactor: 1.45,
    pipeUnitCostMult: 1.25,
    nonPipeCostMult: 1.15,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: SEVERE_LAND_RME_ADDER_PER_HOME,
    notes:
      'Corner case (pessimistic stress): low-end standalone vs. 1.45× effective routing tortuosity on BOTH collection pipe (from 1.22×) and sewer trunk (from 1.15×), +25% pipe cost, +15% plant/hookup, and +$8.5k/home land/easement/RME placeholder. O&M/sewer rates are not stressed here (see lifecycleAnalysis for rate/replacement range).',
  },
  {
    id: 'moderate_stress',
    label: 'Moderate Routing + Land/RME Stress',
    scenarioKind: 'corner',
    standaloneMode: 'low',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.35,
    trunkTortuosityFactor: 1.35,
    pipeUnitCostMult: 1.15,
    nonPipeCostMult: 1.05,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: MODERATE_LAND_RME_ADDER_PER_HOME,
    notes:
      'Corner case (downside stress): low-end standalone vs. 1.35× effective routing tortuosity on BOTH collection pipe and sewer trunk, +15% pipe cost, +5% plant/hookup, and +$5k/home land/easement/RME placeholder. O&M/sewer rates are not stressed here.',
  },
  {
    id: 'all_conventional_counterfactual',
    label: 'All-Conventional Septic Counterfactual',
    scenarioKind: 'corner',
    standaloneMode: 'all_conventional_mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Corner counterfactual: assumes every parcel could install conventional septic (ignoring HAR 11-62 blockers) vs. base cluster engineering (excludes land/RME).',
  },
  {
    id: 'central_realistic',
    label: 'Illustrative Central Case (Incl. $3.5k Land/RME)',
    scenarioKind: 'central',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.25,
    trunkTortuosityFactor: 1.25,
    pipeUnitCostMult: 1.05,
    nonPipeCostMult: 1.05,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Illustrative central benchmark (contingent on placeholder +$3.5k/home land/easement/RME allowance): midpoint standalone vs. 1.25× routing tortuosity on collection & trunk pipe and +5% pipe & non-pipe costs.',
  },
  {
    id: 'base_midpoint',
    label: 'Base Engineering Midpoint',
    scenarioKind: 'central',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Base engineering benchmark (excludes land/easement/RME): midpoint HAR 11-62 standalone vs. 1.22× MST / 1.15× trunk base cluster engineering.',
  },
  {
    id: 'symmetric_plus15',
    label: 'Market Inflation Scaling Check (+15% Both)',
    scenarioKind: 'symmetric',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.15,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.15,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Market-inflation scaling check (not a downside stress test): inflating both standalone and cluster construction +15% scales dollar savings while holding percentage savings roughly constant (~27%), with a +$3.5k/home land/RME placeholder.',
  },
  {
    id: 'symmetric_plus30',
    label: 'Market Inflation Scaling Check (+30% Both)',
    scenarioKind: 'symmetric',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.3,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.3,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Market-inflation scaling check (not a downside stress test): inflating both sides +30% scales dollar savings while percentage remains ~28%, with a +$3.5k/home land/RME placeholder.',
  },
  {
    id: 'high_standalone',
    label: 'High-End Standalone Benchmark',
    scenarioKind: 'corner',
    standaloneMode: 'high',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Corner case (optimistic bound): upper-bound standalone site/ATU pricing vs. base cluster engineering (excludes land/RME).',
  },
];

export const ROBUSTNESS_TIER_LABELS: Record<ClusterRobustnessTier, string> = {
  saves_severe_stress: 'Saves under severe stress',
  saves_moderate_stress: 'Saves under moderate stress',
  saves_base_only: 'Saves at base only',
  does_not_save_base: 'Does not save at base',
};

/**
 * Computes scenario cluster capital directly from the optimizer's explicit
 * component breakdown (no back-derived residuals). Collection pipe scales by
 * (tortuosityFactor / 1.22) and municipal sewer trunk scales by
 * (trunkTortuosityFactor / 1.15), so a 1.45× stress applies true 1.45× to both.
 */
export function computeScenarioClusterCapital(
  breakdown: ClusterCostBreakdown,
  parcelCount: number,
  params: {
    tortuosityFactor: number;
    trunkTortuosityFactor?: number;
    pipeUnitCostMult: number;
    nonPipeCostMult: number;
    clusterInflationMult?: number;
    governanceLandAdderPerHome: number;
  }
): number {
  const collectionRoutingRatio = params.tortuosityFactor / BASE_ROUTING_TORTUOSITY_FACTOR;
  const effectiveTrunkTort =
    params.trunkTortuosityFactor ??
    (params.tortuosityFactor === BASE_ROUTING_TORTUOSITY_FACTOR
      ? SEWER_TRUNK_TORTUOSITY_FACTOR
      : params.tortuosityFactor);
  const trunkRoutingRatio = effectiveTrunkTort / SEWER_TRUNK_TORTUOSITY_FACTOR;

  const scaledCollectionPipe =
    breakdown.collectionPipeCost * collectionRoutingRatio * params.pipeUnitCostMult;
  const scaledTrunkExtension =
    breakdown.trunkExtensionCost * trunkRoutingRatio * params.pipeUnitCostMult;
  const scaledNonPipe =
    (breakdown.hookupsCost + breakdown.treatmentOrTieInFixedCost + breakdown.smaAllowanceCost) *
    params.nonPipeCostMult;
  const inflation = params.clusterInflationMult ?? 1.0;

  return Math.round(
    (scaledCollectionPipe + scaledTrunkExtension + scaledNonPipe) *
      breakdown.engineeringMultiplier *
      inflation +
      params.governanceLandAdderPerHome * parcelCount
  );
}

/** Annual Year-1 cluster O&M cost per home using sourced county sewer schedules for sewer extensions. */
export function getClusterAnnualOmPerHome(
  strategy: ClusterStrategy,
  county: HawaiiCounty,
  usageBenchmark: SewerUsageBenchmarkId = DEFAULT_SEWER_USAGE_BENCHMARK
): number {
  return strategy === 'sewer_extension'
    ? getCountyAnnualSewerUtility(county, usageBenchmark)
    : ANNUAL_OM_CLUSTER_PER_HOME;
}

/** Present value of 30-yr mechanical replacement cycles for a standalone individual system. */
export function getStandaloneReplacementPv(
  systemType: SystemType,
  discountRate: number,
  replacementCase: ReplacementCaseId = 'mid',
  horizonYears: number = LIFECYCLE_HORIZON_YEARS
): number {
  const sched = REPLACEMENT_SCHEDULES_BY_CASE[replacementCase];
  if (systemType === 'atu') {
    return presentValueReplacementSchedule(sched.atu, discountRate, horizonYears);
  }
  if (systemType === 'conventional_septic') {
    return presentValueReplacementSchedule(sched.conventionalSeptic, discountRate, horizonYears);
  }
  return presentValueReplacementSchedule(sched.sewerExtensionPerHome, discountRate, horizonYears);
}

/** Present value of 30-yr per-home mechanical replacement cycles for a cluster system. */
export function getClusterReplacementPvPerHome(
  strategy: ClusterStrategy,
  collectionTech: CollectionTech,
  discountRate: number,
  replacementCase: ReplacementCaseId = 'mid',
  horizonYears: number = LIFECYCLE_HORIZON_YEARS
): number {
  const sched = REPLACEMENT_SCHEDULES_BY_CASE[replacementCase];
  if (strategy === 'sewer_extension') {
    return presentValueReplacementSchedule(sched.sewerExtensionPerHome, discountRate, horizonYears);
  }
  const list =
    collectionTech === 'low_pressure_step'
      ? sched.clusterStepPerHome
      : sched.clusterGravityPerHome;
  return presentValueReplacementSchedule(list, discountRate, horizonYears);
}

/**
 * Evaluates a single cluster across all default capital sensitivity scenarios to assign
 * its capital robustness tier, list of saving scenarios, and 30-yr lifecycle savings (3%,
 * adopted scheduled escalation at median 6 kgal usage, mid replacement).
 */
export function evaluateSingleClusterRobustness(args: {
  breakdown: ClusterCostBreakdown;
  strategy: ClusterStrategy;
  collectionTech: CollectionTech;
  county: HawaiiCounty;
  parcelCount: number;
  standaloneLowUsd: number;
  standaloneMidUsd: number;
  standaloneHighUsd: number;
  standaloneConvMidUsd: number;
  standaloneNonSewerAnnualOmUsd: number;
  standaloneDirectSewerCount: number;
  standaloneReplacementPv3Usd: number;
}): {
  robustnessTier: ClusterRobustnessTier;
  savingScenarioIds: string[];
  lifecycleSavings3PctUsd: number;
} {
  const savingScenarioIds: string[] = [];

  for (const spec of DEFAULT_SENSITIVITY_SCENARIOS) {
    const rawStandalone =
      spec.standaloneMode === 'low'
        ? args.standaloneLowUsd
        : spec.standaloneMode === 'high'
          ? args.standaloneHighUsd
          : spec.standaloneMode === 'all_conventional_mid'
            ? args.standaloneConvMidUsd
            : args.standaloneMidUsd;
    const standaloneCap = Math.round(rawStandalone * spec.standaloneInflationMult);
    const clusterCap = computeScenarioClusterCapital(args.breakdown, args.parcelCount, spec);
    if (standaloneCap > clusterCap) {
      savingScenarioIds.push(spec.id);
    }
  }

  let robustnessTier: ClusterRobustnessTier;
  if (savingScenarioIds.includes('severe_stress')) {
    robustnessTier = 'saves_severe_stress';
  } else if (savingScenarioIds.includes('moderate_stress')) {
    robustnessTier = 'saves_moderate_stress';
  } else if (savingScenarioIds.includes('base_midpoint')) {
    robustnessTier = 'saves_base_only';
  } else {
    robustnessTier = 'does_not_save_base';
  }

  const pv3 = presentValueAnnuityFactor(DEFAULT_REAL_DISCOUNT_RATE, LIFECYCLE_HORIZON_YEARS);
  const sewerBillPv3PerHome = computeSewerUtilityPvPerHome({
    county: args.county,
    ratePath: 'scheduled_escalation',
    usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
    discountRate: DEFAULT_REAL_DISCOUNT_RATE,
    postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
    inflationRate: ASSUMED_ANNUAL_INFLATION_RATE,
    horizonYears: LIFECYCLE_HORIZON_YEARS,
  });

  const baseClusterCap = computeScenarioClusterCapital(args.breakdown, args.parcelCount, {
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
  });

  const standaloneSewerPv3 = args.standaloneDirectSewerCount * sewerBillPv3PerHome;
  const standaloneNonSewerOmPv3 = args.standaloneNonSewerAnnualOmUsd * pv3;
  const clusterOmOrSewerPv3 =
    args.strategy === 'sewer_extension'
      ? args.parcelCount * sewerBillPv3PerHome
      : args.parcelCount * ANNUAL_OM_CLUSTER_PER_HOME * pv3;
  const clusterReplPv3 =
    getClusterReplacementPvPerHome(
      args.strategy,
      args.collectionTech,
      DEFAULT_REAL_DISCOUNT_RATE,
      'mid',
      LIFECYCLE_HORIZON_YEARS
    ) * args.parcelCount;

  const standaloneNpc3 =
    args.standaloneMidUsd +
    standaloneSewerPv3 +
    standaloneNonSewerOmPv3 +
    args.standaloneReplacementPv3Usd;
  const clusterNpc3 = baseClusterCap + clusterOmOrSewerPv3 + clusterReplPv3;

  return {
    robustnessTier,
    savingScenarioIds,
    lifecycleSavings3PctUsd: Math.round(standaloneNpc3 - clusterNpc3),
  };
}

// Deterministic Mulberry32 PRNG for reproducible parameter-sweep simulation
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleTriangular(rng: () => number, r: TriangularRange): number {
  const u = rng();
  const fc = (r.mode - r.min) / (r.max - r.min);
  if (u < fc) {
    return r.min + Math.sqrt(u * (r.max - r.min) * (r.mode - r.min));
  }
  return r.max - Math.sqrt((1 - u) * (r.max - r.min) * (r.max - r.mode));
}

function summarizeDraws(sorted: number[]): MonteCarloMetricSummary {
  const n = sorted.length;
  if (n === 0) {
    return {
      medianSavingsUsd: 0,
      p10SavingsUsd: 0,
      p90SavingsUsd: 0,
      positiveSavingsDrawSharePct: 0,
    };
  }
  const at = (q: number) => sorted[Math.min(n - 1, Math.max(0, Math.floor(q * (n - 1))))];
  let pos = 0;
  for (const v of sorted) if (v > 0) pos++;
  return {
    medianSavingsUsd: Math.round(at(0.5)),
    p10SavingsUsd: Math.round(at(0.1)),
    p90SavingsUsd: Math.round(at(0.9)),
    positiveSavingsDrawSharePct: Math.round((pos / n) * 1000) / 10,
  };
}

interface ClusterPrecomputedMetrics {
  county: HawaiiCounty;
  strategy: ClusterStrategy;
  collectionTech: CollectionTech;
  parcelCount: number;
  atuCount: number;
  convCount: number;
  directSewerCount: number;
  standaloneNonSewerAnnualOm: number;
  baseCapitalSavingsUsd: number;
  centralCapitalSavingsUsd: number;
}

function evaluateLifecycleGroup(
  items: ClusterPrecomputedMetrics[],
  opts: {
    ratePath: SewerRatePathId;
    replacementCase: ReplacementCaseId;
    clusterOmCase?: ClusterOmCaseId;
    usageBenchmark: SewerUsageBenchmarkId;
    postScheduleRealEscalation: number;
    discountRate: number;
  }
): {
  baseCapitalSavingsUsd: number;
  centralCapitalSavingsUsd: number;
  sewerBillsDeltaUsd: number;
  omServiceDeltaUsd: number;
  replacementDeltaUsd: number;
  lifecycleMinusCapitalDeltaUsd: number;
  baseNpcSavingsUsd: number;
  centralNpcSavingsUsd: number;
} {
  const pvAnnuity = presentValueAnnuityFactor(opts.discountRate, LIFECYCLE_HORIZON_YEARS);
  const clusterAnnualOmPerHome =
    CLUSTER_OM_ANNUAL_BY_CASE[opts.clusterOmCase ?? 'mid'] ?? ANNUAL_OM_CLUSTER_PER_HOME;
  const sewerPvByCounty: Record<HawaiiCounty, number> = {
    Honolulu: computeSewerUtilityPvPerHome({
      county: 'Honolulu',
      ratePath: opts.ratePath,
      usageBenchmark: opts.usageBenchmark,
      discountRate: opts.discountRate,
      postScheduleRealEscalation: opts.postScheduleRealEscalation,
    }),
    Maui: computeSewerUtilityPvPerHome({
      county: 'Maui',
      ratePath: opts.ratePath,
      usageBenchmark: opts.usageBenchmark,
      discountRate: opts.discountRate,
      postScheduleRealEscalation: opts.postScheduleRealEscalation,
    }),
    Kauai: computeSewerUtilityPvPerHome({
      county: 'Kauai',
      ratePath: opts.ratePath,
      usageBenchmark: opts.usageBenchmark,
      discountRate: opts.discountRate,
      postScheduleRealEscalation: opts.postScheduleRealEscalation,
    }),
    Hawaii: computeSewerUtilityPvPerHome({
      county: 'Hawaii',
      ratePath: opts.ratePath,
      usageBenchmark: opts.usageBenchmark,
      discountRate: opts.discountRate,
      postScheduleRealEscalation: opts.postScheduleRealEscalation,
    }),
  };

  const atuRepl = getStandaloneReplacementPv('atu', opts.discountRate, opts.replacementCase);
  const convRepl = getStandaloneReplacementPv(
    'conventional_septic',
    opts.discountRate,
    opts.replacementCase
  );
  const stepRepl = getClusterReplacementPvPerHome(
    'decentralized_cluster',
    'low_pressure_step',
    opts.discountRate,
    opts.replacementCase
  );
  const gravRepl = getClusterReplacementPvPerHome(
    'decentralized_cluster',
    'gravity_sewer',
    opts.discountRate,
    opts.replacementCase
  );

  let baseCapSav = 0;
  let centralCapSav = 0;
  let sewerBillsDelta = 0;
  let omServiceDelta = 0;
  let replacementDelta = 0;

  for (const it of items) {
    baseCapSav += it.baseCapitalSavingsUsd;
    centralCapSav += it.centralCapitalSavingsUsd;

    const sewerPv = sewerPvByCounty[it.county];
    const standSewerPv = it.directSewerCount * sewerPv;
    const clustSewerPv = it.strategy === 'sewer_extension' ? it.parcelCount * sewerPv : 0;
    sewerBillsDelta += standSewerPv - clustSewerPv;

    const standOmPv = it.standaloneNonSewerAnnualOm * pvAnnuity;
    const clustOmPv =
      it.strategy === 'decentralized_cluster'
        ? it.parcelCount * clusterAnnualOmPerHome * pvAnnuity
        : 0;
    omServiceDelta += standOmPv - clustOmPv;

    const standReplPv = it.atuCount * atuRepl + it.convCount * convRepl;
    const clustReplPv =
      it.strategy === 'sewer_extension'
        ? 0
        : it.parcelCount * (it.collectionTech === 'low_pressure_step' ? stepRepl : gravRepl);
    replacementDelta += standReplPv - clustReplPv;
  }

  const rSewer = Math.round(sewerBillsDelta);
  const rOm = Math.round(omServiceDelta);
  const rRepl = Math.round(replacementDelta);
  const delta = rSewer + rOm + rRepl;
  return {
    baseCapitalSavingsUsd: Math.round(baseCapSav),
    centralCapitalSavingsUsd: Math.round(centralCapSav),
    sewerBillsDeltaUsd: rSewer,
    omServiceDeltaUsd: rOm,
    replacementDeltaUsd: rRepl,
    lifecycleMinusCapitalDeltaUsd: delta,
    baseNpcSavingsUsd: Math.round(baseCapSav) + delta,
    centralNpcSavingsUsd: Math.round(centralCapSav) + delta,
  };
}

export function computeClusterSensitivity(
  inputs: Array<{
    cesspools: CesspoolRecord[];
    feasibilityById: Map<string, ParcelFeasibility>;
    clusters: ClusterZone[];
  }>,
  specs: SensitivityScenarioSpec[] = DEFAULT_SENSITIVITY_SCENARIOS,
  monteCarloOptions: { seed?: number; draws?: number } = {}
): StatewideSensitivitySummary {
  let clusteredParcels = 0;
  let clusterCount = 0;
  let convCount = 0;
  let atuCount = 0;
  let sewerCount = 0;

  const robustnessCounts: Record<ClusterRobustnessTier, number> = {
    saves_severe_stress: 0,
    saves_moderate_stress: 0,
    saves_base_only: 0,
    does_not_save_base: 0,
  };

  // Pre-aggregate linear statewide totals for fast parameter-sweep draws
  let sumStandaloneLow = 0;
  let sumStandaloneMid = 0;
  let sumStandaloneHigh = 0;
  let sumCollectionPipeWithEng = 0;
  let sumTrunkPipeWithEng = 0;
  let sumNonPipeWithEng = 0;

  // Default lifecycle assumptions for main scenario table & parameter sweep:
  // adopted multi-year rate schedules (2.5% CPI defl., 0% post-schedule real esc), 6 kgal median usage, mid replacement
  const pvFactors = SENSITIVITY_DISCOUNT_RATES.map((rate) => ({
    rate,
    pv: presentValueAnnuityFactor(rate, LIFECYCLE_HORIZON_YEARS),
    sewerPvByCounty: {
      Honolulu: computeSewerUtilityPvPerHome({
        county: 'Honolulu',
        ratePath: 'scheduled_escalation',
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        discountRate: rate,
      }),
      Maui: computeSewerUtilityPvPerHome({
        county: 'Maui',
        ratePath: 'scheduled_escalation',
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        discountRate: rate,
      }),
      Kauai: computeSewerUtilityPvPerHome({
        county: 'Kauai',
        ratePath: 'scheduled_escalation',
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        discountRate: rate,
      }),
      Hawaii: computeSewerUtilityPvPerHome({
        county: 'Hawaii',
        ratePath: 'scheduled_escalation',
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        discountRate: rate,
      }),
    } as Record<HawaiiCounty, number>,
    convReplPv: getStandaloneReplacementPv('conventional_septic', rate, 'mid'),
    sumStandaloneLifecycleNonCap: 0,
    sumClusterLifecycleNonCap: 0,
  }));

  const accum = specs.map((spec) => ({
    spec,
    standaloneTotalUsd: 0,
    clusterTotalUsd: 0,
    positiveSavingsClusterCount: 0,
    lifecycle: pvFactors.map(({ rate, pv, convReplPv }) => ({
      rate,
      pv,
      convReplPv,
      standaloneNpcUsd: 0,
      clusterNpcUsd: 0,
      positiveSavingsClusterCount: 0,
    })),
  }));

  const centralSpec =
    specs.find((s) => s.id === 'central_realistic') ??
    DEFAULT_SENSITIVITY_SCENARIOS.find((s) => s.id === 'central_realistic')!;
  const baseSpec =
    specs.find((s) => s.id === 'base_midpoint') ??
    DEFAULT_SENSITIVITY_SCENARIOS.find((s) => s.id === 'base_midpoint')!;

  const clusterMetricsList: ClusterPrecomputedMetrics[] = [];

  for (const { cesspools, feasibilityById, clusters } of inputs) {
    const cpById = new Map(cesspools.map((c) => [c.id, c]));

    for (const cl of clusters) {
      clusterCount++;
      robustnessCounts[cl.robustnessTier]++;

      let clLow = 0;
      let clMid = 0;
      let clHigh = 0;
      let clConvMid = 0;
      let clNonSewerAnnualOm = 0;
      let clConvAnnualOm = 0;
      let clAtuCount = 0;
      let clConvCount = 0;
      let clDirectSewerCount = 0;
      let firstTmk = '';

      for (const pid of cl.parcelIds) {
        const cp = cpById.get(pid);
        const feas = feasibilityById.get(pid);
        if (!cp || !feas) continue;
        if (!firstTmk) firstTmk = cp.tmk;
        clusteredParcels++;

        const rec = feas.recommendedIndividual;
        if (rec.type === 'conventional_septic') {
          convCount++;
          clConvCount++;
          clNonSewerAnnualOm += rec.annualOmCost;
        } else if (rec.type === 'atu') {
          atuCount++;
          clAtuCount++;
          clNonSewerAnnualOm += rec.annualOmCost;
        } else if (rec.type === 'sewer_extension') {
          sewerCount++;
          clDirectSewerCount++;
        }

        clLow += rec.costLow;
        clMid += rec.costMid;
        clHigh += rec.costHigh;

        const convOpt = feas.options.find((o) => o.type === 'conventional_septic');
        clConvMid += convOpt ? convOpt.costMid : 30500;
        clConvAnnualOm += ANNUAL_OM_CONVENTIONAL_SEPTIC;
      }

      const county = countyFromTmk(firstTmk);
      const baseClusterCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, baseSpec);
      const centralClusterCap = computeScenarioClusterCapital(
        cl.costBreakdown,
        cl.parcelCount,
        centralSpec
      );

      clusterMetricsList.push({
        county,
        strategy: cl.strategy,
        collectionTech: cl.collectionTech,
        parcelCount: cl.parcelCount,
        atuCount: clAtuCount,
        convCount: clConvCount,
        directSewerCount: clDirectSewerCount,
        standaloneNonSewerAnnualOm: clNonSewerAnnualOm,
        baseCapitalSavingsUsd: clMid - baseClusterCap,
        centralCapitalSavingsUsd: clMid - centralClusterCap,
      });

      const clStandNonCapByRate = pvFactors.map((pf) => {
        const sewerPv = clDirectSewerCount * pf.sewerPvByCounty[county];
        const omPv = clNonSewerAnnualOm * pf.pv;
        const replPv =
          clAtuCount * getStandaloneReplacementPv('atu', pf.rate, 'mid') +
          clConvCount * pf.convReplPv;
        return sewerPv + omPv + replPv;
      });

      const clClustNonCapByRate = pvFactors.map((pf) => {
        const omOrSewerPv =
          cl.strategy === 'sewer_extension'
            ? cl.parcelCount * pf.sewerPvByCounty[county]
            : cl.parcelCount * ANNUAL_OM_CLUSTER_PER_HOME * pf.pv;
        const replPv =
          getClusterReplacementPvPerHome(cl.strategy, cl.collectionTech, pf.rate, 'mid') *
          cl.parcelCount;
        return omOrSewerPv + replPv;
      });

      sumStandaloneLow += clLow;
      sumStandaloneMid += clMid;
      sumStandaloneHigh += clHigh;
      sumCollectionPipeWithEng +=
        cl.costBreakdown.collectionPipeCost * cl.costBreakdown.engineeringMultiplier;
      sumTrunkPipeWithEng +=
        cl.costBreakdown.trunkExtensionCost * cl.costBreakdown.engineeringMultiplier;
      sumNonPipeWithEng +=
        (cl.costBreakdown.hookupsCost +
          cl.costBreakdown.treatmentOrTieInFixedCost +
          cl.costBreakdown.smaAllowanceCost) *
        cl.costBreakdown.engineeringMultiplier;

      for (let rIdx = 0; rIdx < pvFactors.length; rIdx++) {
        pvFactors[rIdx].sumStandaloneLifecycleNonCap += clStandNonCapByRate[rIdx];
        pvFactors[rIdx].sumClusterLifecycleNonCap += clClustNonCapByRate[rIdx];
      }

      for (const row of accum) {
        const rawStand =
          row.spec.standaloneMode === 'low'
            ? clLow
            : row.spec.standaloneMode === 'high'
              ? clHigh
              : row.spec.standaloneMode === 'all_conventional_mid'
                ? clConvMid
                : clMid;
        const standCap = Math.round(rawStand * row.spec.standaloneInflationMult);
        const clustCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, row.spec);

        row.standaloneTotalUsd += standCap;
        row.clusterTotalUsd += clustCap;
        if (standCap > clustCap) row.positiveSavingsClusterCount++;

        for (let rIdx = 0; rIdx < row.lifecycle.length; rIdx++) {
          const lc = row.lifecycle[rIdx];
          const standNonCap =
            row.spec.standaloneMode === 'all_conventional_mid'
              ? clConvAnnualOm * lc.pv + lc.convReplPv * cl.parcelCount
              : clStandNonCapByRate[rIdx];
          const standNpc = standCap + standNonCap;
          const clustNpc = clustCap + clClustNonCapByRate[rIdx];
          lc.standaloneNpcUsd += standNpc;
          lc.clusterNpcUsd += clustNpc;
          if (standNpc > clustNpc) lc.positiveSavingsClusterCount++;
        }
      }
    }
  }

  // Seeded parameter sweep (default 2,000 draws; uniform statewide parameter draw)
  const seed = monteCarloOptions.seed ?? MONTE_CARLO_SEED;
  const draws = monteCarloOptions.draws ?? MONTE_CARLO_DRAWS;
  const rng = createMulberry32(seed);
  const mcCapitalDraws: number[] = new Array(draws);
  const mcLifecycleDraws: number[][] = pvFactors.map(() => new Array(draws));

  for (let i = 0; i < draws; i++) {
    const pos = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.standalonePosition);
    const tort = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.tortuosityFactor);
    const pipeMult = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.pipeUnitCostMult);
    const nonPipeMult = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.nonPipeCostMult);
    const landAdder = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.governanceLandAdderPerHome);
    const sharedInfl = sampleTriangular(rng, MONTE_CARLO_DISTRIBUTIONS.sharedInflationMult);

    const rawStand =
      pos <= 0.5
        ? sumStandaloneLow + (sumStandaloneMid - sumStandaloneLow) * (pos * 2)
        : sumStandaloneMid + (sumStandaloneHigh - sumStandaloneMid) * ((pos - 0.5) * 2);
    const standCap = rawStand * sharedInfl;
    const clustCap =
      (sumCollectionPipeWithEng * (tort / BASE_ROUTING_TORTUOSITY_FACTOR) * pipeMult +
        sumTrunkPipeWithEng * (tort / SEWER_TRUNK_TORTUOSITY_FACTOR) * pipeMult +
        sumNonPipeWithEng * nonPipeMult) *
        sharedInfl +
      landAdder * clusteredParcels;

    const capSav = standCap - clustCap;
    mcCapitalDraws[i] = capSav;

    for (let j = 0; j < pvFactors.length; j++) {
      const nonCapSav =
        pvFactors[j].sumStandaloneLifecycleNonCap - pvFactors[j].sumClusterLifecycleNonCap;
      mcLifecycleDraws[j][i] = capSav + nonCapSav;
    }
  }

  mcCapitalDraws.sort((a, b) => a - b);
  mcLifecycleDraws.forEach((arr) => arr.sort((a, b) => a - b));

  // --- Item 5: Structured Lifecycle Sensitivity Analysis at 3% Real Discount Rate ---
  const ratePaths: SewerRatePathId[] = [
    'flat_rates',
    'scheduled_escalation',
    'scheduled_with_bill183',
  ];
  const replCases: ReplacementCaseId[] = ['low', 'mid', 'high'];

  const buildMatrixRow = (
    ratePath: SewerRatePathId,
    replacementCase: ReplacementCaseId,
    usageBenchmark: SewerUsageBenchmarkId,
    postScheduleRealEscalation: number
  ): LifecycleMatrixRow => {
    const res = evaluateLifecycleGroup(clusterMetricsList, {
      ratePath,
      replacementCase,
      usageBenchmark,
      postScheduleRealEscalation,
      discountRate: DEFAULT_REAL_DISCOUNT_RATE,
    });
    return {
      ratePath,
      ratePathLabel: SEWER_RATE_PATH_LABELS[ratePath],
      replacementCase,
      usageBenchmark,
      postScheduleRealEscalation,
      discountRate: DEFAULT_REAL_DISCOUNT_RATE,
      baseMidpointCapitalSavingsUsd: res.baseCapitalSavingsUsd,
      baseMidpointNpcSavingsUsd: res.baseNpcSavingsUsd,
      centralBenchmarkCapitalSavingsUsd: res.centralCapitalSavingsUsd,
      centralBenchmarkNpcSavingsUsd: res.centralNpcSavingsUsd,
      lifecycleMinusCapitalDeltaUsd: res.lifecycleMinusCapitalDeltaUsd,
      sewerBillsDeltaUsd: res.sewerBillsDeltaUsd,
      omServiceDeltaUsd: res.omServiceDeltaUsd,
      replacementDeltaUsd: res.replacementDeltaUsd,
    };
  };

  const matrixAt3Pct: LifecycleMatrixRow[] = [];
  for (const rp of ratePaths) {
    for (const rc of replCases) {
      matrixAt3Pct.push(
        buildMatrixRow(
          rp,
          rc,
          DEFAULT_SEWER_USAGE_BENCHMARK,
          DEFAULT_POST_SCHEDULE_REAL_ESCALATION
        )
      );
    }
  }

  const usageBenchmarkRowsAt3Pct: LifecycleMatrixRow[] = [];
  for (const rp of ['scheduled_escalation', 'scheduled_with_bill183'] as SewerRatePathId[]) {
    for (const ub of ['low', 'median', 'high'] as SewerUsageBenchmarkId[]) {
      usageBenchmarkRowsAt3Pct.push(
        buildMatrixRow(rp, 'mid', ub, DEFAULT_POST_SCHEDULE_REAL_ESCALATION)
      );
    }
  }

  const postScheduleEscalationRowsAt3Pct: LifecycleMatrixRow[] = [];
  for (const rp of ['scheduled_escalation', 'scheduled_with_bill183'] as SewerRatePathId[]) {
    for (const esc of POST_SCHEDULE_REAL_ESCALATION_RATES) {
      postScheduleEscalationRowsAt3Pct.push(
        buildMatrixRow(rp, 'mid', DEFAULT_SEWER_USAGE_BENCHMARK, esc)
      );
    }
  }

  const buildSlice = (
    key: string,
    label: string,
    ratePath: SewerRatePathId,
    subset: ClusterPrecomputedMetrics[]
  ): LifecycleSliceBreakdown => {
    const res = evaluateLifecycleGroup(subset, {
      ratePath,
      replacementCase: 'mid',
      usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
      postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
      discountRate: DEFAULT_REAL_DISCOUNT_RATE,
    });
    let sewClust = 0;
    let decClust = 0;
    let parcels = 0;
    for (const it of subset) {
      parcels += it.parcelCount;
      if (it.strategy === 'sewer_extension') sewClust++;
      else decClust++;
    }
    return {
      key,
      label,
      ratePath,
      clusterCount: subset.length,
      sewerExtClusterCount: sewClust,
      decentralizedClusterCount: decClust,
      parcelCount: parcels,
      baseCapitalSavingsUsd: res.baseCapitalSavingsUsd,
      baseNpcSavingsUsd: res.baseNpcSavingsUsd,
      centralCapitalSavingsUsd: res.centralCapitalSavingsUsd,
      centralNpcSavingsUsd: res.centralNpcSavingsUsd,
      lifecycleMinusCapitalDeltaUsd: res.lifecycleMinusCapitalDeltaUsd,
      sewerBillsDeltaUsd: res.sewerBillsDeltaUsd,
      omServiceDeltaUsd: res.omServiceDeltaUsd,
      replacementDeltaUsd: res.replacementDeltaUsd,
    };
  };

  const decentItems = clusterMetricsList.filter((c) => c.strategy === 'decentralized_cluster');
  const clusterOmRowsAt3Pct: ClusterOmSensitivityRow[] = [];
  for (const rp of ['scheduled_escalation', 'scheduled_with_bill183'] as SewerRatePathId[]) {
    for (const omCase of ['low', 'mid', 'high'] as ClusterOmCaseId[]) {
      const fullRes = evaluateLifecycleGroup(clusterMetricsList, {
        ratePath: rp,
        replacementCase: 'mid',
        clusterOmCase: omCase,
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
        discountRate: DEFAULT_REAL_DISCOUNT_RATE,
      });
      const decRes = evaluateLifecycleGroup(decentItems, {
        ratePath: rp,
        replacementCase: 'mid',
        clusterOmCase: omCase,
        usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
        postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
        discountRate: DEFAULT_REAL_DISCOUNT_RATE,
      });
      clusterOmRowsAt3Pct.push({
        ratePath: rp,
        clusterOmCase: omCase,
        clusterAnnualOmPerHomeUsd: CLUSTER_OM_ANNUAL_BY_CASE[omCase],
        baseMidpointNpcSavingsUsd: fullRes.baseNpcSavingsUsd,
        centralBenchmarkNpcSavingsUsd: fullRes.centralNpcSavingsUsd,
        lifecycleMinusCapitalDeltaUsd: fullRes.lifecycleMinusCapitalDeltaUsd,
        sewerBillsDeltaUsd: fullRes.sewerBillsDeltaUsd,
        omServiceDeltaUsd: fullRes.omServiceDeltaUsd,
        replacementDeltaUsd: fullRes.replacementDeltaUsd,
        decentralizedOnlyDeltaUsd: decRes.lifecycleMinusCapitalDeltaUsd,
      });
    }
  }

  const byClusterTypeAt3Pct: LifecycleSliceBreakdown[] = [];
  const sewerExtEvidenceSplitAt3Pct: LifecycleSliceBreakdown[] = [];
  for (const rp of ['scheduled_escalation', 'scheduled_with_bill183'] as SewerRatePathId[]) {
    byClusterTypeAt3Pct.push(
      buildSlice(
        'sewer_extension',
        'Municipal Sewer Extension',
        rp,
        clusterMetricsList.filter((c) => c.strategy === 'sewer_extension')
      ),
      buildSlice('decentralized_cluster', 'Decentralized Cluster Plant', rp, decentItems)
    );
    sewerExtEvidenceSplitAt3Pct.push(
      buildSlice(
        'sewer_ext_mapped_main',
        'Sewer Ext. (Mapped County Mains: Oʻahu, Maui, Hawaiʻi)',
        rp,
        clusterMetricsList.filter((c) => c.strategy === 'sewer_extension' && c.county !== 'Kauai')
      ),
      buildSlice(
        'sewer_ext_kauai_fallback',
        'Sewer Ext. (Kauaʻi WWTP Fallback — No Mapped Mains)',
        rp,
        clusterMetricsList.filter((c) => c.strategy === 'sewer_extension' && c.county === 'Kauai')
      )
    );
  }

  // Compute exact lifecycle impact if Kauaʻi's 59 unmapped-main WWTP-fallback clusters
  // were treated as decentralized cluster plants instead of municipal sewer extensions
  const kauaiFallbackItems = clusterMetricsList.filter(
    (c) => c.strategy === 'sewer_extension' && c.county === 'Kauai'
  );
  const kauaiAsSewer = evaluateLifecycleGroup(kauaiFallbackItems, {
    ratePath: 'scheduled_escalation',
    replacementCase: 'mid',
    clusterOmCase: 'mid',
    usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
    postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
    discountRate: DEFAULT_REAL_DISCOUNT_RATE,
  });
  const kauaiAsDecent = evaluateLifecycleGroup(
    kauaiFallbackItems.map((c) => ({ ...c, strategy: 'decentralized_cluster' as ClusterStrategy })),
    {
      ratePath: 'scheduled_escalation',
      replacementCase: 'mid',
      clusterOmCase: 'mid',
      usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
      postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
      discountRate: DEFAULT_REAL_DISCOUNT_RATE,
    }
  );
  const kauaiFallbackReclassifiedDeltaUsd =
    kauaiAsDecent.lifecycleMinusCapitalDeltaUsd - kauaiAsSewer.lifecycleMinusCapitalDeltaUsd;

  const countyOrder: HawaiiCounty[] = ['Honolulu', 'Maui', 'Kauai', 'Hawaii'];
  const countyLabels: Record<HawaiiCounty, string> = {
    Honolulu: 'Honolulu County (Oʻahu)',
    Maui: 'Maui County',
    Kauai: 'Kauaʻi County',
    Hawaii: 'Hawaiʻi County (Hawaiʻi Island)',
  };
  const byCountyAt3Pct: LifecycleSliceBreakdown[] = [];
  for (const rp of ['scheduled_escalation', 'scheduled_with_bill183'] as SewerRatePathId[]) {
    for (const ct of countyOrder) {
      byCountyAt3Pct.push(
        buildSlice(
          ct,
          countyLabels[ct],
          rp,
          clusterMetricsList.filter((c) => c.county === ct)
        )
      );
    }
  }

  const baseVals = matrixAt3Pct.map((r) => r.baseMidpointNpcSavingsUsd);
  const centralVals = matrixAt3Pct.map((r) => r.centralBenchmarkNpcSavingsUsd);

  // Compute the exact 3x3x3 full cross (3 rate paths × 3 replacement cases × 3 cluster O&M cases)
  const fullCrossBaseVals: number[] = [];
  const fullCrossCentralVals: number[] = [];
  for (const rp of ratePaths) {
    for (const rc of replCases) {
      for (const omCase of ['low', 'mid', 'high'] as ClusterOmCaseId[]) {
        const res = evaluateLifecycleGroup(clusterMetricsList, {
          ratePath: rp,
          replacementCase: rc,
          clusterOmCase: omCase,
          usageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
          postScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
          discountRate: DEFAULT_REAL_DISCOUNT_RATE,
        });
        fullCrossBaseVals.push(res.baseNpcSavingsUsd);
        fullCrossCentralVals.push(res.centralNpcSavingsUsd);
      }
    }
  }
  const replLowRow = matrixAt3Pct.find(
    (r) => r.ratePath === 'scheduled_escalation' && r.replacementCase === 'low'
  )!;
  const replMidRow = matrixAt3Pct.find(
    (r) => r.ratePath === 'scheduled_escalation' && r.replacementCase === 'mid'
  )!;
  const replHighRow = matrixAt3Pct.find(
    (r) => r.ratePath === 'scheduled_escalation' && r.replacementCase === 'high'
  )!;

  const countyYear1MonthlyBillsUsd = {
    Honolulu: {
      low4Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Honolulu,
        COUNTY_SEWER_SCHEDULES.Honolulu.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.low
      ),
      median6Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Honolulu,
        COUNTY_SEWER_SCHEDULES.Honolulu.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.median
      ),
      high9Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Honolulu,
        COUNTY_SEWER_SCHEDULES.Honolulu.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.high
      ),
      sourceUrl: COUNTY_SEWER_SCHEDULES.Honolulu.sourceUrl,
      retrievedDate: COUNTY_SEWER_SCHEDULES.Honolulu.retrievedDate,
    },
    Maui: {
      low4Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Maui,
        COUNTY_SEWER_SCHEDULES.Maui.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.low
      ),
      median6Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Maui,
        COUNTY_SEWER_SCHEDULES.Maui.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.median
      ),
      high9Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Maui,
        COUNTY_SEWER_SCHEDULES.Maui.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.high
      ),
      sourceUrl: COUNTY_SEWER_SCHEDULES.Maui.sourceUrl,
      retrievedDate: COUNTY_SEWER_SCHEDULES.Maui.retrievedDate,
    },
    Kauai: {
      low4Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Kauai,
        COUNTY_SEWER_SCHEDULES.Kauai.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.low
      ),
      median6Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Kauai,
        COUNTY_SEWER_SCHEDULES.Kauai.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.median
      ),
      high9Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Kauai,
        COUNTY_SEWER_SCHEDULES.Kauai.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.high
      ),
      sourceUrl: COUNTY_SEWER_SCHEDULES.Kauai.sourceUrl,
      retrievedDate: COUNTY_SEWER_SCHEDULES.Kauai.retrievedDate,
    },
    Hawaii: {
      low4Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Hawaii,
        COUNTY_SEWER_SCHEDULES.Hawaii.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.low
      ),
      median6Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Hawaii,
        COUNTY_SEWER_SCHEDULES.Hawaii.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.median
      ),
      high9Kgal: computeMonthlySewerBillUsd(
        COUNTY_SEWER_SCHEDULES.Hawaii,
        COUNTY_SEWER_SCHEDULES.Hawaii.adoptedSteps[0],
        SEWER_USAGE_BENCHMARKS_KGAL.high
      ),
      sourceUrl: COUNTY_SEWER_SCHEDULES.Hawaii.sourceUrl,
      retrievedDate: COUNTY_SEWER_SCHEDULES.Hawaii.retrievedDate,
    },
  };

  const denom = Math.max(1, clusteredParcels);
  return {
    clusteredParcels,
    clusterCount,
    horizonYears: LIFECYCLE_HORIZON_YEARS,
    defaultRealDiscountRate: DEFAULT_REAL_DISCOUNT_RATE,
    standaloneBaselineSplit: {
      conventionalSeptic: convCount,
      conventionalSepticPct: Math.round((convCount / denom) * 1000) / 10,
      atu: atuCount,
      atuPct: Math.round((atuCount / denom) * 1000) / 10,
      directSewer: sewerCount,
      directSewerPct: Math.round((sewerCount / denom) * 1000) / 10,
    },
    robustnessCounts,
    scenarios: accum.map((row) => {
      const savingsUsd = row.standaloneTotalUsd - row.clusterTotalUsd;
      const effTrunkTort =
        row.spec.trunkTortuosityFactor ??
        (row.spec.tortuosityFactor === BASE_ROUTING_TORTUOSITY_FACTOR
          ? SEWER_TRUNK_TORTUOSITY_FACTOR
          : row.spec.tortuosityFactor);
      return {
        id: row.spec.id,
        label: row.spec.label,
        scenarioKind: row.spec.scenarioKind,
        standaloneMode: row.spec.standaloneMode,
        standaloneInflationMult: row.spec.standaloneInflationMult,
        tortuosityFactor: row.spec.tortuosityFactor,
        trunkTortuosityFactor: effTrunkTort,
        pipeUnitCostMult: row.spec.pipeUnitCostMult,
        nonPipeCostMult: row.spec.nonPipeCostMult,
        clusterInflationMult: row.spec.clusterInflationMult,
        governanceLandAdderPerHome: row.spec.governanceLandAdderPerHome,
        standaloneTotalUsd: Math.round(row.standaloneTotalUsd),
        clusterTotalUsd: Math.round(row.clusterTotalUsd),
        savingsUsd: Math.round(savingsUsd),
        savingsPct:
          row.standaloneTotalUsd > 0
            ? Math.round((savingsUsd / row.standaloneTotalUsd) * 100)
            : 0,
        standaloneAvgPerHomeUsd: Math.round(row.standaloneTotalUsd / denom),
        clusterAvgPerHomeUsd: Math.round(row.clusterTotalUsd / denom),
        positiveSavingsClusterCount: row.positiveSavingsClusterCount,
        lifecycleByDiscountRate: row.lifecycle.map((lc) => {
          const savNpc = lc.standaloneNpcUsd - lc.clusterNpcUsd;
          return {
            discountRate: lc.rate,
            horizonYears: LIFECYCLE_HORIZON_YEARS,
            standaloneNpcUsd: Math.round(lc.standaloneNpcUsd),
            clusterNpcUsd: Math.round(lc.clusterNpcUsd),
            savingsNpcUsd: Math.round(savNpc),
            savingsNpcPct:
              lc.standaloneNpcUsd > 0
                ? Math.round((savNpc / lc.standaloneNpcUsd) * 100)
                : 0,
            standaloneAvgPerHomeNpcUsd: Math.round(lc.standaloneNpcUsd / denom),
            clusterAvgPerHomeNpcUsd: Math.round(lc.clusterNpcUsd / denom),
            positiveSavingsClusterCount: lc.positiveSavingsClusterCount,
          };
        }),
        notes: row.spec.notes,
      };
    }),
    monteCarlo: {
      seed,
      draws,
      horizonYears: LIFECYCLE_HORIZON_YEARS,
      distributions: MONTE_CARLO_DISTRIBUTIONS,
      capitalSavings: summarizeDraws(mcCapitalDraws),
      lifecycleSavingsByDiscountRate: pvFactors.map(({ rate }, idx) => ({
        discountRate: rate,
        ...summarizeDraws(mcLifecycleDraws[idx]),
      })),
    },
    lifecycleAnalysis: {
      discountRate: DEFAULT_REAL_DISCOUNT_RATE,
      horizonYears: LIFECYCLE_HORIZON_YEARS,
      assumedAnnualInflationRate: ASSUMED_ANNUAL_INFLATION_RATE,
      defaultUsageBenchmark: DEFAULT_SEWER_USAGE_BENCHMARK,
      defaultUsageKgalPerMo: SEWER_USAGE_BENCHMARKS_KGAL[DEFAULT_SEWER_USAGE_BENCHMARK],
      defaultRatePath: 'scheduled_escalation',
      defaultReplacementCase: 'mid',
      defaultClusterOmCase: 'mid',
      defaultPostScheduleRealEscalation: DEFAULT_POST_SCHEDULE_REAL_ESCALATION,
      costPerspectiveNote:
        'Mixed cost perspective: capital estimates represent full project engineering cost, whereas municipal sewer bills represent homeowner ratepayer charges (which bundle O&M + systemwide capital recovery, and in General-Fund-subsidized counties like Hawaiʻi County active $52/mo rates understate true county/public lifecycle cost).',
      countyYear1MonthlyBillsUsd,
      matrixAt3Pct,
      clusterOmRowsAt3Pct,
      usageBenchmarkRowsAt3Pct,
      postScheduleEscalationRowsAt3Pct,
      byClusterTypeAt3Pct,
      sewerExtEvidenceSplitAt3Pct,
      byCountyAt3Pct,
      coreRangeAt3Pct: {
        baseMidpointNpcMinUsd: Math.min(...baseVals),
        baseMidpointNpcMaxUsd: Math.max(...baseVals),
        centralBenchmarkNpcMinUsd: Math.min(...centralVals),
        centralBenchmarkNpcMaxUsd: Math.max(...centralVals),
        withClusterOmBaseNpcMinUsd: Math.min(...fullCrossBaseVals),
        withClusterOmBaseNpcMaxUsd: Math.max(...fullCrossBaseVals),
        withClusterOmCentralNpcMinUsd: Math.min(...fullCrossCentralVals),
        withClusterOmCentralNpcMaxUsd: Math.max(...fullCrossCentralVals),
        replacementDeltaLowUsd: replLowRow.replacementDeltaUsd,
        replacementDeltaMidUsd: replMidRow.replacementDeltaUsd,
        replacementDeltaHighUsd: replHighRow.replacementDeltaUsd,
        kauaiFallbackReclassifiedDeltaUsd,
      },
    },
  };
}
