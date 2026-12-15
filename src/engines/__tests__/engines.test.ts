import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../feasibility';
import { evaluateFinancialAid } from '../financialAid';
import { runClusterOptimization } from '../clusterOptimizer';
import { computeClusterSensitivity } from '../sensitivity';
import type { CesspoolRecord, ParcelFeasibility, RegionDataset } from '../../types/cesspool';

const sampleTightCoastal: CesspoolRecord = {
  id: 'CP-TEST-1',
  tmk: '147012005',
  tmkFormatted: '1-4-7-012:005',
  lon: -157.842,
  lat: 21.458,
  town: 'Kahaluʻu',
  ahupuaa: 'Kahaluʻu',
  moku: 'Koʻolaupoko',
  blockId: '16937',
  priorityLevel: 1,
  priorityScore: 132.4,
  prioritySource: 'HCPT Census Block',
  in2017CpZone: true,
  lotAreaSqFt: 5100,
  qpubLink: null,
  zoningCode: 'R-5',
  zoningDesc: 'R-5 Residential District',
  inSma: true,
  uicZone: 'Below UIC Line',
  aboveUicLine: false,
  floodZone: 'AE',
  inSfha: true,
  distCoastM: 24,
  distStreamM: 80,
  distWetlandM: 120,
  distMunWellM: 2400,
  distDomWellM: 1800,
  depthToWaterM: 0.95,
  elevationM: 1.6,
  slopeDeg: 1.8,
  rainfallIn: 62,
  depthToBedrockCm: null,
  soilSepticRating: 'Very limited',
  ksatRep: 5.5,
  floodFreq: 'Occasional',
  osdsDensityPerAcre: 3.1,
  inSlr2030: true,
  inSlr2050: true,
  inSlr2100: true,
  inWellCaptureZone: false,
  coralRank: 3,
  reefFishRank: 3,
  nearSwimBeach: true,
  effluentGpd: 600,
  nitrogenKgDay: 0.14,
  phosphorusKgDay: 0.04,
  effluentSource: 'DOH OSDS',
  nearestSewerMainM: 420,
  nearestSewerDiameterIn: 8,
  nearestSewerOwner: 'CITY',
  nearestWwtpM: 1600,
  nearestWwtpName: 'Kailua',
};

const sampleSpaciousUpland: CesspoolRecord = {
  ...sampleTightCoastal,
  id: 'CP-TEST-2',
  tmk: '145020010',
  tmkFormatted: '1-4-5-020:010',
  town: 'Kāneʻohe',
  ahupuaa: 'Kāneʻohe',
  priorityLevel: 3,
  lotAreaSqFt: 16500,
  zoningCode: 'R-10',
  zoningDesc: 'R-10 Residential District',
  inSma: false,
  uicZone: 'Above UIC Line',
  aboveUicLine: true,
  floodZone: 'X',
  inSfha: false,
  distCoastM: 1800,
  distStreamM: 420,
  distWetlandM: 600,
  depthToWaterM: 8.5,
  elevationM: 45,
  slopeDeg: 4.0,
  soilSepticRating: 'Not limited',
  ksatRep: 28,
  inSlr2030: false,
  inSlr2050: false,
  inSlr2100: false,
  nearSwimBeach: false,
  nearestSewerMainM: 900,
};

describe('HAR 11-62 & UIC Parcel Feasibility Engine', () => {
  it('flags tight coastal SLR/flood parcel as severe and conventional-infeasible', () => {
    const res = evaluateParcelFeasibility(sampleTightCoastal);
    expect(res.overallDifficulty).toBe('severe');
    expect(res.conventionalAllowed).toBe(false);
    expect(res.requiresEngineeredOrOffsite).toBe(true);
    expect(res.reefUrgencyScore).toBeGreaterThanOrEqual(85);
    const conv = res.options.find((o) => o.type === 'conventional_septic');
    expect(conv?.verdict).toBe('infeasible');
    expect(conv?.blockers.length).toBeGreaterThanOrEqual(3);
  });

  it('flags Above UIC Line and recommends direct sewer tie-in when within 65m of a City sewer main', () => {
    const nearSewerLot: CesspoolRecord = {
      ...sampleTightCoastal,
      aboveUicLine: true,
      uicZone: 'Above UIC Line',
      nearestSewerMainM: 35,
      nearestSewerDiameterIn: 8,
    };
    const res = evaluateParcelFeasibility(nearSewerLot);
    const uicCheck = res.checks.find((c) => c.id === 'uic_line');
    expect(uicCheck?.status).toBe('verify');
    expect(res.recommendedIndividual.type).toBe('sewer_extension');
    expect(res.recommendedIndividual.verdict).toBe('feasible');
  });

  it('approves spacious upland parcel for conventional septic', () => {
    const res = evaluateParcelFeasibility(sampleSpaciousUpland);
    expect(res.overallDifficulty).toBe('standard');
    expect(res.conventionalAllowed).toBe(true);
    expect(res.recommendedIndividual.type).toBe('conventional_septic');
    expect(res.recommendedIndividual.verdict).toBe('feasible');
    expect(res.checks.some((c) => c.status === 'no_gis_flag')).toBe(true);
  });
});

describe('Cluster Cost Sensitivity Engine', () => {
  it('recomputes scenarios with routing tortuosity, pipe cost, and land/RME adders', () => {
    const lots: CesspoolRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...sampleTightCoastal,
      id: `CP-SENS-${i}`,
      tmk: `1410230${10 + i}`,
      lon: -157.695 + i * 0.00025,
      lat: 21.335 + (i % 2) * 0.00018,
    }));
    const feasMap = new Map(lots.map((l) => [l.id, evaluateParcelFeasibility(l)]));
    const opt = runClusterOptimization(lots, feasMap, {
      maxSpacingMeters: 120,
      minClusterSize: 8,
      maxClusterSize: 55,
      priorityFilter: 'p1_p2',
      townFilter: 'ALL',
      targetBudgetMillions: 15,
    });
    const sens = computeClusterSensitivity([
      { cesspools: lots, feasibilityById: feasMap, clusters: opt.clusters },
    ]);
    expect(sens.clusteredParcels).toBe(10);
    const severe = sens.scenarios.find((s) => s.id === 'severe_stress')!;
    const base = sens.scenarios.find((s) => s.id === 'base_midpoint')!;
    expect(severe.clusterTotalUsd).toBeGreaterThan(base.clusterTotalUsd);
    expect(base.clusterTotalUsd).toBe(opt.totalClusterCostAllClusters);
  });
});

describe('2026 Hawaiʻi Financial Aid Engine', () => {
  it('matches LMI Priority 1 rural senior homeowner to HGIA CCLP, EPA design, and USDA 504', () => {
    const aid = evaluateFinancialAid(
      sampleTightCoastal,
      {
        householdSize: 2,
        annualIncome: 52000,
        isPrimaryResidence: true,
        isSenior62Plus: true,
        isRuralEligible: true,
      },
      42000,
      true
    );
    expect(aid.amiPct).toBeLessThanOrEqual(50);
    expect(aid.totalEstimatedGrants).toBeGreaterThan(15000);
    expect(aid.programs.find((p) => p.id === 'hgias_cclp')?.eligible).toBe(true);
    expect(aid.programs.find((p) => p.id === 'epa_design')?.eligible).toBe(true);
    expect(aid.programs.find((p) => p.id === 'usda_504')?.eligible).toBe(true);
    expect(aid.programs.find((p) => p.id === 'cwsrf_cluster')?.eligible).toBe(true);
    expect(aid.bestLoanAprPct).toBe(1.0);
  });

  it('activates Kauaʻi County up-to-$20k grant and Kauaʻi County AMI limits', () => {
    const aid = evaluateFinancialAid(
      sampleTightCoastal,
      {
        householdSize: 3,
        annualIncome: 95000,
        isPrimaryResidence: true,
        isSenior62Plus: false,
        isRuralEligible: true,
      },
      42000,
      true,
      'Kauai'
    );
    expect(aid.countyLabel).toBe('Kauaʻi County');
    const kauaiGrant = aid.programs.find((p) => p.id === 'kauai_grant');
    expect(kauaiGrant?.eligible).toBe(true);
    expect(kauaiGrant?.estimatedGrantOrSubsidy).toBe(20000);
  });

  it('excludes Priority 3 high-income household from Phase 1 CCLP', () => {
    const aid = evaluateFinancialAid(
      sampleSpaciousUpland,
      {
        householdSize: 2,
        annualIncome: 220000,
        isPrimaryResidence: true,
        isSenior62Plus: false,
        isRuralEligible: false,
      },
      30000,
      false
    );
    expect(aid.programs.find((p) => p.id === 'hgias_cclp')?.eligible).toBe(false);
    expect(aid.totalEstimatedGrants).toBe(0);
  });
});

const hasStatewideData = fs.existsSync(
  path.resolve(process.cwd(), 'public/data/oahu-windward.json')
);

describe('Spatial Cluster Optimizer', () => {
  it('clusters synthetic neighboring cesspools with positive savings and MST pipes', () => {
    const clusterLots: CesspoolRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...sampleTightCoastal,
      id: `CP-SYN-${i}`,
      tmk: `1470120${String(i).padStart(2, '0')}`,
      lon: -157.842 + (i % 5) * 0.00035,
      lat: 21.458 + Math.floor(i / 5) * 0.00035,
    }));
    const feasMap = new Map<string, ParcelFeasibility>();
    for (const cp of clusterLots) feasMap.set(cp.id, evaluateParcelFeasibility(cp));

    const summary = runClusterOptimization(clusterLots, feasMap, {
      maxSpacingMeters: 120,
      minClusterSize: 6,
      maxClusterSize: 55,
      priorityFilter: 'p1_p2',
      townFilter: 'ALL',
      targetBudgetMillions: 5,
    });
    expect(summary.clusterCount).toBe(1);
    expect(summary.clusteredParcels).toBe(10);
    expect(summary.clusters[0].mstPipeLengthM).toBeGreaterThan(0);
    expect(summary.clusters[0].hull.length).toBeGreaterThanOrEqual(4);
  });

  it.skipIf(!hasStatewideData)(
    'covers all 82,000+ statewide cesspools across 11 regions and clusters Oʻahu with real sewer mains',
    () => {
      const manifestPath = path.resolve(process.cwd(), 'public/data/regions.json');
      const regions = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { totalCesspools: number }[];
      expect(regions.length).toBe(11);
      const statewideTotal = regions.reduce((s, r) => s + r.totalCesspools, 0);
      expect(statewideTotal).toBeGreaterThan(80000);

      const dataPath = path.resolve(process.cwd(), 'public/data/oahu-windward.json');
      const dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8')) as RegionDataset;
      expect(dataset.cesspools.length).toBeGreaterThan(3000);
      expect(dataset.meta.sewerWithin150mCount).toBeGreaterThan(200);
      expect(dataset.meta.uicAboveCount).toBeGreaterThan(500);

      const feasMap = new Map<string, ParcelFeasibility>();
      for (const cp of dataset.cesspools) {
        feasMap.set(cp.id, evaluateParcelFeasibility(cp));
      }

      const summary = runClusterOptimization(dataset.cesspools, feasMap, {
        maxSpacingMeters: 120,
        minClusterSize: 8,
        maxClusterSize: 55,
        priorityFilter: 'p1_p2',
        townFilter: 'ALL',
        targetBudgetMillions: 15,
      });

      expect(summary.clusterCount).toBeGreaterThan(5);
      expect(summary.clusteredParcels).toBeGreaterThan(100);
      expect(summary.totalAnnualNitrogenDivertedKg).toBeGreaterThan(1000);
      expect(summary.clusters.some((c) => c.strategy === 'sewer_extension')).toBe(true);
      expect(summary.clusters.some((c) => c.strategy === 'decentralized_cluster')).toBe(true);
    }
  );
});
