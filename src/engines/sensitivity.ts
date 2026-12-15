import type { CesspoolRecord, ClusterZone, ParcelFeasibility } from '../types/cesspool';

export interface SensitivityScenarioSpec {
  id: string;
  label: string;
  standaloneMode: 'low' | 'mid' | 'high' | 'all_conventional_mid';
  tortuosityFactor: number;
  pipeUnitCostMult: number;
  nonPipeCostMult: number;
  governanceLandAdderPerHome: number;
  notes: string;
}

export interface SensitivityScenarioResult {
  id: string;
  label: string;
  standaloneMode: SensitivityScenarioSpec['standaloneMode'];
  tortuosityFactor: number;
  pipeUnitCostMult: number;
  nonPipeCostMult: number;
  governanceLandAdderPerHome: number;
  standaloneTotalUsd: number;
  clusterTotalUsd: number;
  savingsUsd: number;
  savingsPct: number;
  standaloneAvgPerHomeUsd: number;
  clusterAvgPerHomeUsd: number;
  positiveSavingsClusterCount: number;
  notes: string;
}

export interface StatewideSensitivitySummary {
  clusteredParcels: number;
  clusterCount: number;
  standaloneBaselineSplit: {
    conventionalSeptic: number;
    conventionalSepticPct: number;
    atu: number;
    atuPct: number;
    directSewer: number;
    directSewerPct: number;
  };
  scenarios: SensitivityScenarioResult[];
}

export const DEFAULT_SENSITIVITY_SCENARIOS: SensitivityScenarioSpec[] = [
  {
    id: 'severe_stress',
    label: 'Severe Routing + Land/RME Stress',
    standaloneMode: 'low',
    tortuosityFactor: 1.45,
    pipeUnitCostMult: 1.25,
    nonPipeCostMult: 1.15,
    governanceLandAdderPerHome: 8500,
    notes:
      'Low-end standalone vs. 1.45× routing tortuosity, +25% pipe trenching, +15% plant/hookup, and +$8.5k/home land/easement/RME overhead.',
  },
  {
    id: 'moderate_institutional',
    label: 'Moderate Routing + Land/RME Stress',
    standaloneMode: 'low',
    tortuosityFactor: 1.35,
    pipeUnitCostMult: 1.15,
    nonPipeCostMult: 1.05,
    governanceLandAdderPerHome: 5000,
    notes:
      'Low-end standalone vs. 1.35× tortuosity, +15% pipe cost, +5% plant/hookup, and +$5k/home easement/RME overhead.',
  },
  {
    id: 'all_conventional_counterfactual',
    label: 'All-Conventional Septic Counterfactual',
    standaloneMode: 'all_conventional_mid',
    tortuosityFactor: 1.22,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Counterfactual assuming every parcel could install conventional septic (ignoring HAR 11-62 blockers) vs. base cluster engineering.',
  },
  {
    id: 'base_midpoint',
    label: 'Base Engineering Midpoint',
    standaloneMode: 'mid',
    tortuosityFactor: 1.22,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Midpoint HAR 11-62 standalone pathway vs. 1.22× MST base cluster engineering (excludes land acquisition, easements, and RME setup).',
  },
  {
    id: 'high_standalone',
    label: 'High-End Standalone Benchmark',
    standaloneMode: 'high',
    tortuosityFactor: 1.22,
    pipeUnitCostMult: 1.0,
    nonPipeCostMult: 1.0,
    governanceLandAdderPerHome: 0,
    notes:
      'Upper-bound standalone site/ATU pricing vs. base cluster engineering.',
  },
];

function computeScenarioClusterCost(cl: ClusterZone, spec: SensitivityScenarioSpec): number {
  const basePipeUnitCost = cl.collectionTech === 'low_pressure_step' ? 165 : 260;
  const basePipeCost = cl.mstPipeLengthM * basePipeUnitCost;
  const basePreMultTotal = cl.clusterTotalCost / 1.15;
  const baseNonPipeCost = Math.max(0, basePreMultTotal - basePipeCost);

  const scaledPipeCost = basePipeCost * (spec.tortuosityFactor / 1.22) * spec.pipeUnitCostMult;
  const scaledNonPipeCost = baseNonPipeCost * spec.nonPipeCostMult;
  return Math.round(
    (scaledPipeCost + scaledNonPipeCost) * 1.15 + spec.governanceLandAdderPerHome * cl.parcelCount
  );
}

export function computeClusterSensitivity(
  inputs: Array<{
    cesspools: CesspoolRecord[];
    feasibilityById: Map<string, ParcelFeasibility>;
    clusters: ClusterZone[];
  }>,
  specs: SensitivityScenarioSpec[] = DEFAULT_SENSITIVITY_SCENARIOS
): StatewideSensitivitySummary {
  let clusteredParcels = 0;
  let clusterCount = 0;
  let convCount = 0;
  let atuCount = 0;
  let sewerCount = 0;

  const accum = specs.map((spec) => ({
    spec,
    standaloneTotalUsd: 0,
    clusterTotalUsd: 0,
    positiveSavingsClusterCount: 0,
  }));

  for (const { cesspools, feasibilityById, clusters } of inputs) {
    const cpById = new Map(cesspools.map((c) => [c.id, c]));

    for (const cl of clusters) {
      clusterCount++;
      let clLow = 0;
      let clMid = 0;
      let clHigh = 0;
      let clConvMid = 0;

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
        const convOpt = feas.options.find((o) => o.type === 'conventional_septic');
        clConvMid += convOpt ? convOpt.costMid : 30500;
      }

      for (const row of accum) {
        const stand =
          row.spec.standaloneMode === 'low'
            ? clLow
            : row.spec.standaloneMode === 'high'
              ? clHigh
              : row.spec.standaloneMode === 'all_conventional_mid'
                ? clConvMid
                : clMid;
        const clust = computeScenarioClusterCost(cl, row.spec);
        row.standaloneTotalUsd += stand;
        row.clusterTotalUsd += clust;
        if (stand > clust) row.positiveSavingsClusterCount++;
      }
    }
  }

  const denom = Math.max(1, clusteredParcels);
  return {
    clusteredParcels,
    clusterCount,
    standaloneBaselineSplit: {
      conventionalSeptic: convCount,
      conventionalSepticPct: Math.round((convCount / denom) * 1000) / 10,
      atu: atuCount,
      atuPct: Math.round((atuCount / denom) * 1000) / 10,
      directSewer: sewerCount,
      directSewerPct: Math.round((sewerCount / denom) * 1000) / 10,
    },
    scenarios: accum.map((row) => {
      const savingsUsd = row.standaloneTotalUsd - row.clusterTotalUsd;
      return {
        id: row.spec.id,
        label: row.spec.label,
        standaloneMode: row.spec.standaloneMode,
        tortuosityFactor: row.spec.tortuosityFactor,
        pipeUnitCostMult: row.spec.pipeUnitCostMult,
        nonPipeCostMult: row.spec.nonPipeCostMult,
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
        notes: row.spec.notes,
      };
    }),
  };
}
