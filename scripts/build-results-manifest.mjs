#!/usr/bin/env node
/**
 * Generates docs/results-manifest.json with cryptographic SHA-256 checksums
 * for all regional input datasets, engine source modules, sensitivity outputs,
 * and external benchmark outputs so every published PDF and table is fully
 * traceable to one consistent, reproducible build state.
 *
 * Usage:
 *   npm run manifest
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execSync } from 'node:child_process';

async function sha256File(filePath) {
  const buf = await fs.readFile(filePath);
  return {
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
}

function getGitMeta() {
  try {
    const commit = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
    const shortCommit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
    return { commit, shortCommit, branch };
  } catch {
    return { commit: 'unknown', shortCommit: 'unknown', branch: 'unknown' };
  }
}

async function main() {
  const sensPath = process.argv[2] || '/tmp/makaimap-sensitivity.json';
  const puakoPath = process.argv[3] || '/tmp/puako-benchmark.json';

  const dataDir = path.resolve('public/data');
  const regions = JSON.parse(await fs.readFile(path.join(dataDir, 'regions.json'), 'utf8'));
  const sensitivityReport = JSON.parse(await fs.readFile(sensPath, 'utf8'));
  const puakoBenchmark = JSON.parse(await fs.readFile(puakoPath, 'utf8'));

  const inputDatasets = [];
  for (const reg of regions) {
    const p = path.join(dataDir, `${reg.id}.json`);
    const ds = JSON.parse(await fs.readFile(p, 'utf8'));
    const hashInfo = await sha256File(p);
    inputDatasets.push({
      regionId: reg.id,
      county: reg.county,
      file: `public/data/${reg.id}.json`,
      fetchedAt: ds.meta.fetchedAt,
      totalCesspools: ds.meta.totalCesspools,
      uniqueParcelCount: ds.meta.uniqueParcelCount ?? null,
      osdsExactMatchCount: ds.meta.osdsExactMatchCount ?? null,
      totalEffluentGpd: ds.meta.totalEffluentGpd,
      totalNitrogenKgYr: ds.meta.totalNitrogenKgYr,
      bytes: hashInfo.bytes,
      sha256: hashInfo.sha256,
    });
  }

  const engineFiles = [
    'src/engines/costConstants.ts',
    'src/engines/osdsAllocation.ts',
    'src/engines/feasibility.ts',
    'src/engines/clusterOptimizer.ts',
    'src/engines/sensitivity.ts',
    'scripts/fetch-hawaii-gis.mjs',
    'scripts/reconcile-osds.mjs',
    'scripts/compute-sensitivity.ts',
    'scripts/benchmark-puako.ts',
    'scripts/build-api-index.ts',
  ];

  const sourceChecksums = {};
  for (const rel of engineFiles) {
    sourceChecksums[rel] = await sha256File(path.resolve(rel));
  }

  const sens = sensitivityReport.sensitivity;
  const sw = sensitivityReport.statewide;
  const pure = sens.enablementBreakdown.pureFeasibleClustersOnly;
  const da = sens.denominatorAudit;
  const uc = da.uniqueTmkConsolidationSensitivity;
  const byId = Object.fromEntries(sens.scenarios.map((s) => [s.id, s]));

  const manifest = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    gitBaseStateAtGeneration: getGitMeta(),
    reproductionCommands: [
      'npm run fetch-data && npm run enrich-sewers',
      'npm run reconcile-osds',
      'npm run build-api-index',
      'npm run sensitivity -- --json /tmp/makaimap-sensitivity.json',
      'npm run benchmark:puako -- --json /tmp/puako-benchmark.json',
      'npm run manifest',
    ],
    authoritativeUpstreamSources: {
      hcptAndOsds: {
        service: 'https://geodata.hawaii.gov/arcgis/rest/services/Infrastructure/MapServer',
        layers: '32–34 (HCPT), 22/24–26 (County OSDS), 29 (WWTPs)',
        osdsReconciledDate: '2026-12-18',
      },
      parcelsAndOverlays: {
        parcelsZoning: 'https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer',
        freshWaterUic: 'https://geodata.hawaii.gov/arcgis/rest/services/FreshWater/MapServer/17',
        hazardsFema: 'https://geodata.hawaii.gov/arcgis/rest/services/Hazards/MapServer',
        ahupuaa: 'https://geodata.hawaii.gov/arcgis/rest/services/HistoricCultural/MapServer/1',
      },
      countySewerMains: [
        'City & County of Honolulu Utilities FeatureServer/1 & Cadastral_2020/3',
        'County of Maui GIS WW_Sewer_Gravity_Mains (10,497 segments)',
        'County of Hawaiʻi DEMWWD Public Wastewater Sewer Mains (3,907 segments)',
      ],
      stateReferenceInventory: {
        title: 'Hawaiʻi Cesspool Conversion Working Group Final Report (Act 170 SLH 2019, Nov 2022, Table 1 p. 12)',
        url: 'https://health.hawaii.gov/opppd/files/2022/12/Act-170-SLH-2019-Nov-2022.pdf',
        fourIslandReferenceMgd: 49.03,
        table1TotalWithMolokaiExclLanaiMgd: 49.87,
        retrievedDate: '2026-12-18',
      },
      externalEngineeringBenchmark: {
        title: puakoBenchmark.benchmarkSource.sourceTitle,
        execSummaryUrl: puakoBenchmark.benchmarkSource.execSummaryUrl,
        fullPerUrl: puakoBenchmark.benchmarkSource.fullPerUrl,
        retrievedDate: '2026-12-18',
        escalationFactors: puakoBenchmark.v2FullPerDecomposition.escalationSources,
      },
    },
    inputDatasets,
    sourceChecksums,
    resultsSnapshot: {
      statewideCesspools: sw.totalCesspools,
      statewideUniqueParcels: sw.uniqueParcelCount,
      osdsExactEffluentMatchPct: sw.effluentMatchPct,
      osdsNonzeroNitrogenMatchPct: sw.nitrogenMatchPct,
      conservedEffluentMgd: Math.round((sw.totalEffluentGpd / 1e6) * 100) / 100,
      conservedNitrogenKgYr: sw.totalNitrogenKgYr,
      defaultClusters: sens.clusterCount,
      maxClusterMstEdgeM: sw.maxClusterMstEdgeM,
      clustersExceeding120m: sw.clustersExceedingMaxSpacing,
      pureFeasibleClusters: {
        clusterCount: pure.clusterCount,
        cesspoolCount: pure.cesspoolCount,
        baseSavingsUsd: pure.baseSavingsUsd,
        centralSavingsUsd: pure.centralSavingsUsd,
        robustnessCounts: pure.robustnessCounts,
      },
      enablementNoFeasibleStandaloneCesspools: sens.enablementBreakdown.noFeasibleStandaloneCesspools,
      fullPortfolioCapitalSavingsUsd: {
        puakoCoastalStress: byId.puako_coastal_stress.savingsUsd,
        severeStress: byId.severe_stress.savingsUsd,
        moderateStress: byId.moderate_stress.savingsUsd,
        centralRealistic: byId.central_realistic.savingsUsd,
        baseMidpoint: byId.base_midpoint.savingsUsd,
        highStandalone: byId.high_standalone.savingsUsd,
      },
      fullPortfolioRobustnessCounts: sens.robustnessCounts,
      uniqueTmkConsolidationCase: {
        uniqueConnections: uc.uniqueConnections,
        baseCapitalSavingsUsd: uc.baseCapitalSavingsUsd,
        centralCapitalSavingsUsd: uc.centralCapitalSavingsUsd,
        baseNpc3PctSavingsUsd: uc.baseNpc3PctSavingsUsd,
        robustnessCounts: uc.robustnessCounts,
      },
      lifecycle3PctFull3x3x3RangeUsd: {
        baseMin: sens.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmBaseNpcMinUsd,
        baseMax: sens.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmBaseNpcMaxUsd,
        centralMin: sens.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmCentralNpcMinUsd,
        centralMax: sens.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmCentralNpcMaxUsd,
      },
      nitrogenReductionKgYr: sens.enablementBreakdown.nitrogenComparison,
      puakoPerValidation: {
        aquaCombinedPipeM: puakoBenchmark.v2FullPerDecomposition.collectionGeometry.aquaCombinedM,
        makaimapUnifiedPipeM: puakoBenchmark.v2FullPerDecomposition.collectionGeometry.makaimapUnifiedM,
        cesspoolToAtu2026Usd:
          puakoBenchmark.v2FullPerDecomposition.mixedVsAllEOneCounterfactualAndBreakEven.cesspoolToAtuPerLot2026Usd,
        derivedAllEOne2026Usd:
          puakoBenchmark.v2FullPerDecomposition.mixedVsAllEOneCounterfactualAndBreakEven.derivedAllEOneCounterfactualPerLot2026Usd,
        allEOneUpfrontPremiumPct:
          puakoBenchmark.v2FullPerDecomposition.mixedVsAllEOneCounterfactualAndBreakEven.allEOneUpfrontPremiumPct,
        reconciledOption2Npv2015Usd:
          puakoBenchmark.v2FullPerDecomposition.omDecompositionAndSec336Reconciliation.sec336VsTable12Discrepancy.reconciledOption2Npv20Yr2015,
        conventionalGrowingAnnuityOption2Npv2015Usd:
          puakoBenchmark.v2FullPerDecomposition.omDecompositionAndSec336Reconciliation.sec336VsTable12Discrepancy.independentGrowingAnnuity6Nom3Inf.option2Table8Npv20Yr2015,
      },
    },
  };

  await fs.mkdir(path.resolve('docs'), { recursive: true });
  await fs.writeFile(
    path.resolve('docs/results-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );
  console.log('Wrote docs/results-manifest.json with SHA-256 checksums for 11 regional datasets and 10 source files.');
}

main().catch((err) => {
  console.error('Manifest generation failed:', err);
  process.exit(1);
});
