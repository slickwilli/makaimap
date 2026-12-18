/**
 * Generates ultra-compact static edge shards under public/api-data/ from the
 * 11 statewide GIS datasets so Cloudflare Workers can answer /api/v1/* queries
 * across all 82,141 cesspools in <5ms CPU and <3MB RAM.
 *
 * Shards created:
 *  - public/api-data/overview.json            : statewide + county + region + ahupuaʻa rollups
 *  - public/api-data/tmk/{3-digit}.json       : O(1) TMK lookup shards (~180 tiny files)
 *  - public/api-data/grid/{lat}_{lon}.json    : 0.05° spatial grid shards for /nearby & /lookup
 *  - public/api-data/clusters/{regionId}.json : precomputed MST cluster zones per region
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../src/engines/feasibility';
import { runClusterOptimization } from '../src/engines/clusterOptimizer';
import { computeClusterSensitivity } from '../src/engines/sensitivity';
import type {
  CesspoolRecord,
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

const GRID_STEP = 0.05; // ~5.5 km cells

function gridCellKey(lat: number, lon: number): string {
  const gy = Math.floor(lat / GRID_STEP);
  const gx = Math.floor(lon / GRID_STEP);
  return `${gy}_${gx}`;
}

export interface TmkShardEntry {
  regionId: string;
  regionName: string;
  county: string;
  cesspool: CesspoolRecord;
  cluster: {
    id: string;
    rank: number;
    name: string;
    strategy: string;
    collectionTech: string;
    parcelCount: number;
    priority1Count: number;
    costPerParcelCluster: number;
    costPerParcelIndividual: number;
    savingsPerParcel: number;
    savingsPct: number;
    mstPipeLengthM: number;
    annualNitrogenKgDiverted: number;
    roiScore: number;
    robustnessTier: string;
    lifecycleSavings3PctUsd: number;
  } | null;
}

export interface GridShardEntry {
  tmk: string;
  tmkFormatted: string;
  regionId: string;
  county: string;
  lon: number;
  lat: number;
  priorityLevel: 1 | 2 | 3;
  ahupuaa: string;
  streetAddress?: string | null;
  lotAreaSqFt: number | null;
  zoningCode: string | null;
  nearestSewerMainM: number | null;
}

async function main() {
  const dataDir = path.resolve('public/data');
  const apiDir = path.resolve('public/api-data');
  const tmkDir = path.join(apiDir, 'tmk');
  const gridDir = path.join(apiDir, 'grid');
  const clustersDir = path.join(apiDir, 'clusters');

  // Clean & recreate api-data directories
  await fs.rm(apiDir, { recursive: true, force: true });
  await Promise.all([
    fs.mkdir(tmkDir, { recursive: true }),
    fs.mkdir(gridDir, { recursive: true }),
    fs.mkdir(clustersDir, { recursive: true }),
  ]);

  const regions = JSON.parse(
    await fs.readFile(path.join(dataDir, 'regions.json'), 'utf8')
  ) as RegionManifestEntry[];

  const tmkShards = new Map<string, Record<string, TmkShardEntry>>();
  const gridShards = new Map<string, GridShardEntry[]>();

  let totalCesspools = 0;
  let totalUniqueParcels = 0;
  let totalOsdsMatched = 0;
  let totalOsdsNitrogenMatched = 0;
  let totalP1 = 0;
  const sensitivityInputs: Array<{
    cesspools: RegionDataset['cesspools'];
    feasibilityById: Map<string, ParcelFeasibility>;
    clusters: ReturnType<typeof runClusterOptimization>['clusters'];
  }> = [];
  let totalP2 = 0;
  let totalP3 = 0;
  let totalEffluentGpd = 0;
  let totalNitrogenKgYr = 0;
  let totalUicAbove = 0;
  let totalSfha = 0;
  let totalSewerWithin150m = 0;
  let totalClusters = 0;
  let totalClusteredParcels = 0;

  const countyTotals: Record<
    string,
    {
      cesspools: number;
      priority1: number;
      priority2: number;
      priority3: number;
      effluentGpd: number;
      nitrogenKgYr: number;
      clusters: number;
    }
  > = {};

  const regionSummaries = [];

  for (const region of regions) {
    const raw = JSON.parse(
      await fs.readFile(path.join(dataDir, `${region.id}.json`), 'utf8')
    ) as RegionDataset;

    const feasMap = new Map<string, ParcelFeasibility>();
    for (const cp of raw.cesspools) {
      feasMap.set(cp.id, evaluateParcelFeasibility(cp));
    }

    const opt = runClusterOptimization(raw.cesspools, feasMap, DEFAULT_CLUSTER_CONFIG);
    sensitivityInputs.push({
      cesspools: raw.cesspools,
      feasibilityById: feasMap,
      clusters: opt.clusters,
    });
    const clusterById = new Map(opt.clusters.map((c) => [c.id, c]));

    // Write compact per-region cluster artifact (omit raw mstEdges/parcelIds list bloat? keep parcelCount + hull + summary)
    const compactClusters = opt.clusters.map((cl) => ({
      id: cl.id,
      rank: cl.rank,
      name: cl.name,
      town: cl.town,
      ahupuaa: cl.ahupuaa,
      strategy: cl.strategy,
      collectionTech: cl.collectionTech,
      parcelCount: cl.parcelCount,
      uniqueParcelCount: cl.uniqueParcelCount,
      noFeasibleStandaloneCount: cl.noFeasibleStandaloneCount,
      feasibleStandaloneCount: cl.feasibleStandaloneCount,
      feasibleStandaloneIndividualCost: cl.feasibleStandaloneIndividualCost,
      hypotheticalInfeasibleAtuCost: cl.hypotheticalInfeasibleAtuCost,
      priority1Count: cl.priority1Count,
      priority2Count: cl.priority2Count,
      priority3Count: cl.priority3Count,
      tightLotsUnlocked: cl.tightLotsUnlocked,
      slrExposedCount: cl.slrExposedCount,
      smaParcelCount: cl.smaParcelCount,
      uicAboveCount: cl.uicAboveCount,
      sfhaCount: cl.sfhaCount,
      centroid: cl.centroid,
      hull: cl.hull,
      mstPipeLengthM: cl.mstPipeLengthM,
      maxMstEdgeM: cl.maxMstEdgeM,
      avgDistCoastM: cl.avgDistCoastM,
      minNearestSewerMainM: cl.minNearestSewerMainM,
      nearestSewerDiameterIn: cl.nearestSewerDiameterIn,
      elevationRangeM: cl.elevationRangeM,
      individualTotalCost: cl.individualTotalCost,
      clusterTotalCost: cl.clusterTotalCost,
      costBreakdown: cl.costBreakdown,
      costPerParcelCluster: cl.costPerParcelCluster,
      costPerParcelIndividual: cl.costPerParcelIndividual,
      totalSavings: cl.totalSavings,
      savingsPerParcel: cl.savingsPerParcel,
      savingsPct: cl.savingsPct,
      lifecycleSavings3PctUsd: cl.lifecycleSavings3PctUsd,
      robustnessTier: cl.robustnessTier,
      savingScenarioIds: cl.savingScenarioIds,
      totalEffluentGpd: cl.totalEffluentGpd,
      annualNitrogenKgDiverted: cl.annualNitrogenKgDiverted,
      costPerKgNitrogen10Yr: cl.costPerKgNitrogen10Yr,
      roiScore: cl.roiScore,
      rationale: cl.rationale,
    }));

    await fs.writeFile(
      path.join(clustersDir, `${region.id}.json`),
      JSON.stringify({
        regionId: region.id,
        regionName: region.name,
        county: region.county,
        config: DEFAULT_CLUSTER_CONFIG,
        summary: {
          consideredParcels: opt.consideredParcels,
          clusteredParcels: opt.clusteredParcels,
          clusterCount: opt.clusterCount,
          totalIndividualCostAllClusters: opt.totalIndividualCostAllClusters,
          totalClusterCostAllClusters: opt.totalClusterCostAllClusters,
          totalSavingsAllClusters: opt.totalSavingsAllClusters,
          totalAnnualNitrogenDivertedKg: opt.totalAnnualNitrogenDivertedKg,
        },
        clusters: compactClusters,
      }),
      'utf8'
    );

    // Populate TMK shards & spatial grid shards
    for (const cp of raw.cesspools) {
      const tmk = cp.tmk;
      if (tmk && tmk.length >= 5) {
        const pfx = tmk.slice(0, 5);
        let shard = tmkShards.get(pfx);
        if (!shard) {
          shard = {};
          tmkShards.set(pfx, shard);
        }
        const clId = opt.parcelToClusterId.get(cp.id);
        const cl = clId ? clusterById.get(clId) : undefined;
        // If multiple cesspools share a TMK, keep highest priority (lowest number)
        const existing = shard[tmk];
        if (!existing || cp.priorityLevel < existing.cesspool.priorityLevel) {
          shard[tmk] = {
            regionId: region.id,
            regionName: region.name,
            county: region.county,
            cesspool: cp,
            cluster: cl
              ? {
                  id: cl.id,
                  rank: cl.rank,
                  name: cl.name,
                  strategy: cl.strategy,
                  collectionTech: cl.collectionTech,
                  parcelCount: cl.parcelCount,
                  priority1Count: cl.priority1Count,
                  costPerParcelCluster: cl.costPerParcelCluster,
                  costPerParcelIndividual: cl.costPerParcelIndividual,
                  savingsPerParcel: cl.savingsPerParcel,
                  savingsPct: cl.savingsPct,
                  mstPipeLengthM: cl.mstPipeLengthM,
                  annualNitrogenKgDiverted: cl.annualNitrogenKgDiverted,
                  roiScore: cl.roiScore,
                  robustnessTier: cl.robustnessTier,
                  lifecycleSavings3PctUsd: cl.lifecycleSavings3PctUsd,
                }
              : null,
          };
        }
      }

      const cell = gridCellKey(cp.lat, cp.lon);
      let bucket = gridShards.get(cell);
      if (!bucket) {
        bucket = [];
        gridShards.set(cell, bucket);
      }
      bucket.push({
        tmk: cp.tmk,
        tmkFormatted: cp.tmkFormatted,
        regionId: region.id,
        county: region.county,
        lon: cp.lon,
        lat: cp.lat,
        priorityLevel: cp.priorityLevel,
        ahupuaa: cp.ahupuaa,
        ...(cp.streetAddress ? { streetAddress: cp.streetAddress } : {}),
        lotAreaSqFt: cp.lotAreaSqFt,
        zoningCode: cp.zoningCode,
        nearestSewerMainM: cp.nearestSewerMainM,
      });
    }

    // Rollups
    const p1 = raw.meta.priorityCounts['1'] || 0;
    const p2 = raw.meta.priorityCounts['2'] || 0;
    const p3 = raw.meta.priorityCounts['3'] || 0;
    const regOsdsMatched = raw.cesspools.reduce(
      (acc, cp) => acc + (cp.effluentSource === 'DOH OSDS' ? 1 : 0),
      0
    );
    const regOsdsNitrogenMatched = raw.cesspools.reduce((acc, cp) => {
      const hasN =
        cp.nitrogenSource != null
          ? cp.nitrogenSource === 'DOH OSDS'
          : cp.effluentSource === 'DOH OSDS' && cp.nitrogenKgDay !== 0.14;
      return acc + (hasN ? 1 : 0);
    }, 0);
    const regUniqueParcels =
      raw.meta.uniqueParcelCount ?? new Set(raw.cesspools.map((cp) => cp.tmk || cp.id)).size;
    totalCesspools += raw.meta.totalCesspools;
    totalUniqueParcels += regUniqueParcels;
    totalOsdsMatched += regOsdsMatched;
    totalOsdsNitrogenMatched += regOsdsNitrogenMatched;
    totalP1 += p1;
    totalP2 += p2;
    totalP3 += p3;
    totalEffluentGpd += raw.meta.totalEffluentGpd;
    totalNitrogenKgYr += raw.meta.totalNitrogenKgYr;
    totalUicAbove += raw.meta.uicAboveCount || 0;
    totalSfha += raw.meta.sfhaCount || 0;
    totalSewerWithin150m += raw.meta.sewerWithin150mCount || 0;
    totalClusters += opt.clusterCount;
    totalClusteredParcels += opt.clusteredParcels;

    const ct =
      countyTotals[region.county] ||
      (countyTotals[region.county] = {
        cesspools: 0,
        priority1: 0,
        priority2: 0,
        priority3: 0,
        effluentGpd: 0,
        nitrogenKgYr: 0,
        clusters: 0,
      });
    ct.cesspools += raw.meta.totalCesspools;
    ct.priority1 += p1;
    ct.priority2 += p2;
    ct.priority3 += p3;
    ct.effluentGpd += raw.meta.totalEffluentGpd;
    ct.nitrogenKgYr += raw.meta.totalNitrogenKgYr;
    ct.clusters += opt.clusterCount;

    regionSummaries.push({
      id: region.id,
      name: region.name,
      shortName: region.shortName,
      subtitle: region.subtitle,
      county: region.county,
      island: region.island,
      bbox: region.bbox,
      center: region.center,
      hasSewerMains: region.hasSewerMains,
      totalCesspools: raw.meta.totalCesspools,
      uniqueParcelCount: regUniqueParcels,
      osdsEffluentMatchedCount: regOsdsMatched,
      osdsEffluentMatchPct:
        Math.round((regOsdsMatched / Math.max(1, raw.meta.totalCesspools)) * 1000) / 10,
      osdsNitrogenMatchedCount: regOsdsNitrogenMatched,
      osdsNitrogenMatchPct:
        Math.round((regOsdsNitrogenMatched / Math.max(1, raw.meta.totalCesspools)) * 1000) / 10,
      priorityCounts: raw.meta.priorityCounts,
      uicAboveCount: raw.meta.uicAboveCount,
      sfhaCount: raw.meta.sfhaCount,
      sewerWithin150mCount: raw.meta.sewerWithin150mCount,
      totalEffluentGpd: raw.meta.totalEffluentGpd,
      totalNitrogenKgYr: raw.meta.totalNitrogenKgYr,
      clusterCount: opt.clusterCount,
      clusteredParcels: opt.clusteredParcels,
      estimatedClusterSavingsUsd: opt.totalSavingsAllClusters,
      ahupuaaCounts: raw.meta.ahupuaaCounts,
    });
  }

  const sensitivity = computeClusterSensitivity(sensitivityInputs);

  // Write all TMK shards & grid shards in parallel
  let maxTmkBytes = 0;
  let maxGridBytes = 0;

  await Promise.all([
    ...[...tmkShards.entries()].map(async ([pfx, obj]) => {
      const json = JSON.stringify(obj);
      if (json.length > maxTmkBytes) maxTmkBytes = json.length;
      await fs.writeFile(path.join(tmkDir, `${pfx}.json`), json, 'utf8');
    }),
    ...[...gridShards.entries()].map(async ([cell, arr]) => {
      const json = JSON.stringify(arr);
      if (json.length > maxGridBytes) maxGridBytes = json.length;
      await fs.writeFile(path.join(gridDir, `${cell}.json`), json, 'utf8');
    }),
    fs.writeFile(
      path.join(apiDir, 'overview.json'),
      JSON.stringify({
        generatedAt: new Date().toISOString(),
        disclaimer:
          'Independent open-data civic tool (makaimap.org). Not affiliated with the State of Hawaiʻi, DOH, HGIA, or County agencies. Derived from public GIS datasets for preliminary planning only.',
        sources: [
          'Hawaiʻi Statewide GIS Program (geodata.hawaii.gov) — UH Sea Grant / DOH HCPT & County OSDS',
          'City & County of Honolulu GIS (honolulugis) — Sewer Mains & DPP Address Points',
          'Maui County GIS (MauiCountyGIS) & Hawaiʻi County GIS (hawaiicountygis DEMWWD) — Municipal Sewer Mains',
          'DOH Underground Injection Control (UIC), FEMA DFIRM, County Zoning & Ahupuaʻa layers',
        ],
        statewide: {
          totalCesspools,
          uniqueParcelCount: totalUniqueParcels,
          osdsEffluentMatchedCount: totalOsdsMatched,
          osdsEffluentMatchPct:
            Math.round((totalOsdsMatched / Math.max(1, totalCesspools)) * 1000) / 10,
          osdsNitrogenMatchedCount: totalOsdsNitrogenMatched,
          osdsNitrogenMatchPct:
            Math.round((totalOsdsNitrogenMatched / Math.max(1, totalCesspools)) * 1000) / 10,
          priorityCounts: { 1: totalP1, 2: totalP2, 3: totalP3 },
          totalEffluentGpd,
          totalNitrogenKgYr,
          uicAboveCount: totalUicAbove,
          sfhaCount: totalSfha,
          sewerWithin150mCount: totalSewerWithin150m,
          defaultClusterCount: totalClusters,
          defaultClusteredParcels: totalClusteredParcels,
        },
        sensitivity,
        counties: countyTotals,
        regions: regionSummaries,
      }),
      'utf8'
    ),
  ]);

  console.log('\n=== MakaiMap Edge API Shards Built ===');
  console.log(`Total cesspools indexed: ${totalCesspools.toLocaleString()}`);
  console.log(`TMK shards: ${tmkShards.size} files (max ${(maxTmkBytes / 1024).toFixed(0)} KB)`);
  console.log(`Spatial grid shards: ${gridShards.size} files (max ${(maxGridBytes / 1024).toFixed(0)} KB)`);
  console.log(`Cluster region files: ${regions.length} files (${totalClusters} total clusters)`);
}

main().catch((err) => {
  console.error('Failed to build API shards:', err);
  process.exit(1);
});
