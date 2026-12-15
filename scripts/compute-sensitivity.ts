/**
 * Reproducible statewide sensitivity & OSDS match-coverage report generator.
 * Run with: npm run sensitivity
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../src/engines/feasibility';
import { runClusterOptimization } from '../src/engines/clusterOptimizer';
import { computeClusterSensitivity } from '../src/engines/sensitivity';
import type {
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

async function main() {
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
  let effMatched = 0;
  let nitrogenMatched = 0;

  for (const reg of regions) {
    const raw = JSON.parse(
      await fs.readFile(path.join(dataDir, `${reg.id}.json`), 'utf8')
    ) as RegionDataset;
    const feasMap = new Map<string, ParcelFeasibility>();
    for (const cp of raw.cesspools) {
      totalCesspools++;
      if (cp.effluentSource === 'DOH OSDS') effMatched++;
      const hasN =
        cp.nitrogenSource != null
          ? cp.nitrogenSource === 'DOH OSDS'
          : cp.effluentSource === 'DOH OSDS' && cp.nitrogenKgDay !== 0.14;
      if (hasN) nitrogenMatched++;
      feasMap.set(cp.id, evaluateParcelFeasibility(cp));
    }
    const opt = runClusterOptimization(raw.cesspools, feasMap, DEFAULT_CLUSTER_CONFIG);
    inputs.push({ cesspools: raw.cesspools, feasibilityById: feasMap, clusters: opt.clusters });
  }

  const sensitivity = computeClusterSensitivity(inputs);

  console.log('\n=== MakaiMap Statewide OSDS Coverage & Cluster Cost Sensitivity ===');
  console.log(
    `OSDS Effluent Matched : ${effMatched.toLocaleString()} / ${totalCesspools.toLocaleString()} (${((effMatched / totalCesspools) * 100).toFixed(1)}%)`
  );
  console.log(
    `OSDS Nitrogen Matched : ${nitrogenMatched.toLocaleString()} / ${totalCesspools.toLocaleString()} (${((nitrogenMatched / totalCesspools) * 100).toFixed(1)}%)`
  );
  console.log(
    `Standalone Split (${sensitivity.clusteredParcels.toLocaleString()} parcels in ${sensitivity.clusterCount} clusters): ` +
      `ATU ${sensitivity.standaloneBaselineSplit.atuPct}% (${sensitivity.standaloneBaselineSplit.atu.toLocaleString()}), ` +
      `Conventional ${sensitivity.standaloneBaselineSplit.conventionalSepticPct}% (${sensitivity.standaloneBaselineSplit.conventionalSeptic.toLocaleString()}), ` +
      `Direct Sewer ${sensitivity.standaloneBaselineSplit.directSewerPct}% (${sensitivity.standaloneBaselineSplit.directSewer.toLocaleString()})\n`
  );

  for (const s of sensitivity.scenarios) {
    const standM = (s.standaloneTotalUsd / 1e6).toFixed(1);
    const clustM = (s.clusterTotalUsd / 1e6).toFixed(1);
    const savM = (s.savingsUsd / 1e6).toFixed(1);
    const sign = s.savingsUsd >= 0 ? '+' : '';
    console.log(
      `- ${s.label.padEnd(40)} | Stand $${standM}M ($${(s.standaloneAvgPerHomeUsd / 1000).toFixed(1)}k) vs Clust $${clustM}M ($${(s.clusterAvgPerHomeUsd / 1000).toFixed(1)}k) | Net ${sign}$${savM}M (${sign}${s.savingsPct}%) | ${s.positiveSavingsClusterCount}/${sensitivity.clusterCount} clusters save`
    );
  }
}

main().catch((err) => {
  console.error('Sensitivity run failed:', err);
  process.exit(1);
});
