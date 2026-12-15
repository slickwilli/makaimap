import type {
  CesspoolRecord,
  ClusterCostBreakdown,
  ClusterRobustnessTier,
  ClusterStrategy,
  ClusterZone,
  ParcelFeasibility,
} from '../types/cesspool';
import {
  ANNUAL_OM_CLUSTER_PER_HOME,
  ANNUAL_OM_CONVENTIONAL_SEPTIC,
  ANNUAL_OM_SEWER_UTILITY_PER_HOME,
  BASE_ROUTING_TORTUOSITY_FACTOR,
  CENTRAL_LAND_RME_ADDER_PER_HOME,
  DEFAULT_REAL_DISCOUNT_RATE,
  LIFECYCLE_HORIZON_YEARS,
  MODERATE_LAND_RME_ADDER_PER_HOME,
  MONTE_CARLO_DISTRIBUTIONS,
  MONTE_CARLO_DRAWS,
  MONTE_CARLO_SEED,
  SENSITIVITY_DISCOUNT_RATES,
  SEVERE_LAND_RME_ADDER_PER_HOME,
  presentValueAnnuityFactor,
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
}

export const DEFAULT_SENSITIVITY_SCENARIOS: SensitivityScenarioSpec[] = [
  {
    id: 'severe_stress',
    label: 'Severe Routing + Land/RME Stress',
    scenarioKind: 'corner',
    standaloneMode: 'low',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.45,
    pipeUnitCostMult: 1.25,
    nonPipeCostMult: 1.15,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: SEVERE_LAND_RME_ADDER_PER_HOME,
    notes:
      'Corner case (pessimistic bound): low-end standalone vs. 1.45× routing tortuosity on collection & trunk pipe, +25% pipe cost, +15% plant/hookup, and +$8.5k/home land/easement/RME overhead.',
  },
  {
    id: 'moderate_stress',
    label: 'Moderate Routing + Land/RME Stress',
    scenarioKind: 'corner',
    standaloneMode: 'low',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.35,
    pipeUnitCostMult: 1.15,
    nonPipeCostMult: 1.05,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: MODERATE_LAND_RME_ADDER_PER_HOME,
    notes:
      'Corner case (downside stress): low-end standalone vs. 1.35× routing tortuosity on collection & trunk pipe, +15% pipe cost, +5% plant/hookup, and +$5k/home land/easement/RME overhead.',
  },
  {
    id: 'all_conventional_counterfactual',
    label: 'All-Conventional Septic Counterfactual',
    scenarioKind: 'corner',
    standaloneMode: 'all_conventional_mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Corner counterfactual: assumes every parcel could install conventional septic (ignoring HAR 11-62 blockers) vs. base cluster engineering (excludes land/RME).',
  },
  {
    id: 'central_realistic',
    label: 'Central Planning Case (Incl. Land/RME)',
    scenarioKind: 'central',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: 1.25,
    pipeUnitCostMult: 1.05,
    nonPipeCostMult: 1.05,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Central case: midpoint standalone vs. 1.25× routing tortuosity, +5% pipe & non-pipe costs, and +$3.5k/home placeholder land/easement/RME allowance.',
  },
  {
    id: 'base_midpoint',
    label: 'Base Engineering Midpoint',
    scenarioKind: 'central',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Base engineering benchmark (central engineering only, excludes land/easement/RME): midpoint HAR 11-62 standalone vs. 1.22× MST base cluster engineering.',
  },
  {
    id: 'symmetric_plus15',
    label: 'Symmetric Market Inflation (+15% Both)',
    scenarioKind: 'symmetric',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.15,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.15,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Symmetric case: both standalone and cluster construction costs inflate +15% together, plus +$3.5k/home placeholder land/easement/RME allowance.',
  },
  {
    id: 'symmetric_plus30',
    label: 'Symmetric Market Inflation (+30% Both)',
    scenarioKind: 'symmetric',
    standaloneMode: 'mid',
    standaloneInflationMult: 1.3,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.3,
    governanceLandAdderPerHome: CENTRAL_LAND_RME_ADDER_PER_HOME,
    notes:
      'Symmetric case: both standalone and cluster construction costs inflate +30% together, plus +$3.5k/home placeholder land/easement/RME allowance.',
  },
  {
    id: 'high_standalone',
    label: 'High-End Standalone Benchmark',
    scenarioKind: 'corner',
    standaloneMode: 'high',
    standaloneInflationMult: 1.0,
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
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
 * component breakdown (no back-derived residuals). Both collection pipe and
 * municipal sewer trunk extension scale with routing tortuosity and pipe cost.
 */
export function computeScenarioClusterCapital(
  breakdown: ClusterCostBreakdown,
  parcelCount: number,
  params: {
    tortuosityFactor: number;
    pipeUnitCostMult: number;
    nonPipeCostMult: number;
    clusterInflationMult?: number;
    governanceLandAdderPerHome: number;
  }
): number {
  const routingRatio = params.tortuosityFactor / BASE_ROUTING_TORTUOSITY_FACTOR;
  const scaledCollectionPipe =
    breakdown.collectionPipeCost * routingRatio * params.pipeUnitCostMult;
  const scaledTrunkExtension =
    breakdown.trunkExtensionCost * routingRatio * params.pipeUnitCostMult;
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

/** Annual cluster O&M cost per home based on collection/treatment strategy. */
export function getClusterAnnualOmPerHome(strategy: ClusterStrategy): number {
  return strategy === 'sewer_extension'
    ? ANNUAL_OM_SEWER_UTILITY_PER_HOME
    : ANNUAL_OM_CLUSTER_PER_HOME;
}

/**
 * Evaluates a single cluster across all default sensitivity scenarios to assign
 * its robustness tier, list of saving scenarios, and base 30-yr lifecycle savings (3%).
 */
export function evaluateSingleClusterRobustness(args: {
  breakdown: ClusterCostBreakdown;
  strategy: ClusterStrategy;
  parcelCount: number;
  standaloneLowUsd: number;
  standaloneMidUsd: number;
  standaloneHighUsd: number;
  standaloneConvMidUsd: number;
  standaloneAnnualOmUsd: number;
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
  const baseClusterCap = computeScenarioClusterCapital(args.breakdown, args.parcelCount, {
    tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    clusterInflationMult: 1.0,
    governanceLandAdderPerHome: 0,
  });
  const clusterAnnualOm = getClusterAnnualOmPerHome(args.strategy) * args.parcelCount;
  const standaloneNpc3 = args.standaloneMidUsd + args.standaloneAnnualOmUsd * pv3;
  const clusterNpc3 = baseClusterCap + clusterAnnualOm * pv3;

  return {
    robustnessTier,
    savingScenarioIds,
    lifecycleSavings3PctUsd: Math.round(standaloneNpc3 - clusterNpc3),
  };
}

// Deterministic Mulberry32 PRNG for reproducible Monte Carlo simulation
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

  // Pre-aggregate linear statewide totals for fast Monte Carlo draws
  let sumStandaloneLow = 0;
  let sumStandaloneMid = 0;
  let sumStandaloneHigh = 0;
  let sumStandaloneAnnualOm = 0;
  let sumClusterAnnualOm = 0;
  let sumPipeAndTrunkWithEng = 0;
  let sumNonPipeWithEng = 0;

  const pvFactors = SENSITIVITY_DISCOUNT_RATES.map((rate) => ({
    rate,
    pv: presentValueAnnuityFactor(rate, LIFECYCLE_HORIZON_YEARS),
  }));

  const accum = specs.map((spec) => ({
    spec,
    standaloneTotalUsd: 0,
    clusterTotalUsd: 0,
    positiveSavingsClusterCount: 0,
    lifecycle: pvFactors.map(({ rate, pv }) => ({
      rate,
      pv,
      standaloneNpcUsd: 0,
      clusterNpcUsd: 0,
      positiveSavingsClusterCount: 0,
    })),
  }));

  for (const { cesspools, feasibilityById, clusters } of inputs) {
    const cpById = new Map(cesspools.map((c) => [c.id, c]));

    for (const cl of clusters) {
      clusterCount++;
      robustnessCounts[cl.robustnessTier]++;

      let clLow = 0;
      let clMid = 0;
      let clHigh = 0;
      let clConvMid = 0;
      let clStandAnnualOm = 0;
      let clConvAnnualOm = 0;

      for (const pid of cl.parcelIds) {
        const cp = cpById.get(pid);
        const feas = feasibilityById.get(pid);
        if (!cp || !feas) continue;
        clusteredParcels++;

        const rec = feas.recommendedIndividual;
        if (rec.type === 'conventional_septic') convCount++;
        else if (rec.type === 'atu') atuCount++;
        else if (rec.type === 'sewer_extension') sewerCount++;

        clLow += rec.costLow;
        clMid += rec.costMid;
        clHigh += rec.costHigh;
        clStandAnnualOm += rec.annualOmCost;

        const convOpt = feas.options.find((o) => o.type === 'conventional_septic');
        clConvMid += convOpt ? convOpt.costMid : 30500;
        clConvAnnualOm += ANNUAL_OM_CONVENTIONAL_SEPTIC;
      }

      const clClusterAnnualOm = getClusterAnnualOmPerHome(cl.strategy) * cl.parcelCount;

      sumStandaloneLow += clLow;
      sumStandaloneMid += clMid;
      sumStandaloneHigh += clHigh;
      sumStandaloneAnnualOm += clStandAnnualOm;
      sumClusterAnnualOm += clClusterAnnualOm;
      sumPipeAndTrunkWithEng +=
        (cl.costBreakdown.collectionPipeCost + cl.costBreakdown.trunkExtensionCost) *
        cl.costBreakdown.engineeringMultiplier;
      sumNonPipeWithEng +=
        (cl.costBreakdown.hookupsCost +
          cl.costBreakdown.treatmentOrTieInFixedCost +
          cl.costBreakdown.smaAllowanceCost) *
        cl.costBreakdown.engineeringMultiplier;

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

        const standAnnualOm =
          row.spec.standaloneMode === 'all_conventional_mid' ? clConvAnnualOm : clStandAnnualOm;

        for (const lc of row.lifecycle) {
          const standNpc = standCap + standAnnualOm * lc.pv;
          const clustNpc = clustCap + clClusterAnnualOm * lc.pv;
          lc.standaloneNpcUsd += standNpc;
          lc.clusterNpcUsd += clustNpc;
          if (standNpc > clustNpc) lc.positiveSavingsClusterCount++;
        }
      }
    }
  }

  // Seeded Monte Carlo simulation (default 2,000 draws)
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

    // Piecewise linear interpolation from costLow (0) -> costMid (0.5) -> costHigh (1.0)
    const rawStand =
      pos <= 0.5
        ? sumStandaloneLow + (sumStandaloneMid - sumStandaloneLow) * (pos * 2)
        : sumStandaloneMid + (sumStandaloneHigh - sumStandaloneMid) * ((pos - 0.5) * 2);
    const standCap = rawStand * sharedInfl;
    const clustCap =
      (sumPipeAndTrunkWithEng * (tort / BASE_ROUTING_TORTUOSITY_FACTOR) * pipeMult +
        sumNonPipeWithEng * nonPipeMult) *
        sharedInfl +
      landAdder * clusteredParcels;

    const capSav = standCap - clustCap;
    mcCapitalDraws[i] = capSav;

    for (let j = 0; j < pvFactors.length; j++) {
      const omSav = (sumStandaloneAnnualOm - sumClusterAnnualOm) * pvFactors[j].pv;
      mcLifecycleDraws[j][i] = capSav + omSav;
    }
  }

  mcCapitalDraws.sort((a, b) => a - b);
  mcLifecycleDraws.forEach((arr) => arr.sort((a, b) => a - b));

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
      return {
        id: row.spec.id,
        label: row.spec.label,
        scenarioKind: row.spec.scenarioKind,
        standaloneMode: row.spec.standaloneMode,
        standaloneInflationMult: row.spec.standaloneInflationMult,
        tortuosityFactor: row.spec.tortuosityFactor,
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
  };
}
