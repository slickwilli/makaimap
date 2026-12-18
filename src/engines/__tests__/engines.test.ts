import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateParcelFeasibility } from '../feasibility';
import { evaluateFinancialAid } from '../financialAid';
import { fastDistanceMeters, runClusterOptimization } from '../clusterOptimizer';
import {
  allocateParcelOsdsLoad,
  normalizeExactTmk9,
  normalizeOahuTmk8ToExact9,
} from '../osdsAllocation';
import {
  computeClusterSensitivity,
  computeScenarioClusterCapital,
} from '../sensitivity';
import {
  ASSUMED_ANNUAL_INFLATION_RATE,
  BASE_ROUTING_TORTUOSITY_FACTOR,
  CLUSTER_SMA_PERMIT_ALLOWANCE,
  COUNTY_ANNUAL_SEWER_UTILITY_USD,
  COUNTY_SEWER_SCHEDULES,
  DECENTRALIZED_PLANT_FIXED_COST,
  DECENTRALIZED_PLANT_PER_HOME_COST,
  ENGINEERING_CONTINGENCY_MULTIPLIER,
  GRAVITY_HOOKUP_COST_PER_HOME,
  GRAVITY_PIPE_UNIT_COST_PER_M,
  LIFECYCLE_HORIZON_YEARS,
  REPLACEMENT_SCHEDULES_BY_CASE,
  REPLACEMENT_SCHEDULE_ATU,
  SEWER_TIEIN_FIXED_COST,
  SEWER_TIEIN_PER_HOME_FEE,
  SEWER_TRUNK_MIN_LENGTH_M,
  SEWER_TRUNK_TORTUOSITY_FACTOR,
  SEWER_TRUNK_UNIT_COST_PER_M,
  STEP_HOOKUP_COST_PER_HOME,
  STEP_PIPE_UNIT_COST_PER_M,
  computeMonthlySewerBillUsd,
  computeSewerUtilityPvPerHome,
  presentValueAnnuityFactor,
  presentValueReplacementSchedule,
} from '../costConstants';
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
    expect(res.noFeasibleStandalone).toBe(false);
    expect(res.standaloneBaselineKind).toBe('feasible');
    expect(res.recommendedIndividual.type).toBe('conventional_septic');
    expect(res.recommendedIndividual.verdict).toBe('feasible');
    expect(res.checks.some((c) => c.status === 'no_gis_flag')).toBe(true);
  });

  it('flags no_feasible_standalone when all standalone options are infeasible (3,500 sq ft lot, 800 m from sewer)', () => {
    const tinyLot: CesspoolRecord = {
      ...sampleSpaciousUpland,
      id: 'CP-TINY-3500',
      lotAreaSqFt: 3500,
      nearestSewerMainM: 800,
    };
    const res = evaluateParcelFeasibility(tinyLot);
    const standalone = res.options.filter((o) => o.type !== 'cluster_system');
    expect(standalone.every((o) => o.verdict === 'infeasible')).toBe(true);
    expect(res.noFeasibleStandalone).toBe(true);
    expect(res.standaloneBaselineKind).toBe('no_feasible_standalone');
    expect(res.recommendedIndividual.verdict).toBe('infeasible');
    expect(res.recommendedIndividual.summary).toContain('hypothetical ATU');
  });
});

describe('OSDS Parcel-Level Load Conservation & Exact TMK Normalization', () => {
  it('conserves parcel-total effluent and nitrogen when multiple cesspools share one TMK', () => {
    const parcelOsds = {
      townRaw: null,
      effluentGpd: 1200,
      nitrogenKgDay: 0.28,
      phosphorusKgDay: 0.08,
      osdsAcres: 0.25,
      joinSource: 'exact_tmk9' as const,
    };
    const cp1 = allocateParcelOsdsLoad(parcelOsds, 2);
    const cp2 = allocateParcelOsdsLoad(parcelOsds, 2);

    expect(cp1.parcelCesspoolCount).toBe(2);
    expect(cp1.effluentGpd + cp2.effluentGpd).toBeCloseTo(1200, 2);
    expect((cp1.nitrogenKgDay + cp2.nitrogenKgDay) * 365).toBeCloseTo(102.2, 1);
    expect(cp1.effluentSource).toBe('DOH OSDS');
    expect(cp1.osdsJoinMethod).toBe('exact_tmk9');
  });

  it('rejects ambiguous 8-digit neighbor-island prefixes while reconstructing exact Oʻahu 9-digit TMKs', () => {
    expect(normalizeExactTmk9('3-1-5-012:004')).toBe('315012004');
    expect(normalizeExactTmk9('31501200')).toBe('');
    expect(normalizeOahuTmk8ToExact9(41016018)).toBe('141016018');
    expect(normalizeOahuTmk8ToExact9(0)).toBe('');
  });
});

describe('Cluster Cost Sensitivity Engine', () => {
  it('recomputes one cluster cost directly from shared constants and raw components without drift', () => {
    const lots: CesspoolRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...sampleTightCoastal,
      id: `CP-RAW-${i}`,
      tmk: `1410230${10 + i}`,
      lon: -157.695 + i * 0.00025,
      lat: 21.335 + (i % 2) * 0.00018,
      nearestSewerMainM: 900,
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
    expect(opt.clusters.length).toBe(1);
    const cl = opt.clusters[0];
    expect(cl.strategy).toBe('decentralized_cluster');

    // Recompute from scratch using exported constants and raw cluster components
    const pipeUnit =
      cl.collectionTech === 'low_pressure_step'
        ? STEP_PIPE_UNIT_COST_PER_M
        : GRAVITY_PIPE_UNIT_COST_PER_M;
    const hookupUnit =
      cl.collectionTech === 'low_pressure_step'
        ? STEP_HOOKUP_COST_PER_HOME
        : GRAVITY_HOOKUP_COST_PER_HOME;
    // Note: cl.mstPipeLengthM already embeds BASE_ROUTING_TORTUOSITY_FACTOR (1.22x)
    const expectedCollectionPipe = Math.round(cl.mstPipeLengthM * pipeUnit);
    const expectedHookups = cl.parcelCount * hookupUnit;
    const expectedPlant =
      DECENTRALIZED_PLANT_FIXED_COST + cl.parcelCount * DECENTRALIZED_PLANT_PER_HOME_COST;
    const expectedSma = lots.some((l) => l.inSma) ? CLUSTER_SMA_PERMIT_ALLOWANCE : 0;
    const expectedTotal = Math.round(
      (expectedCollectionPipe + expectedHookups + expectedPlant + expectedSma) *
        ENGINEERING_CONTINGENCY_MULTIPLIER
    );

    expect(cl.costBreakdown.collectionPipeCost).toBe(expectedCollectionPipe);
    expect(cl.costBreakdown.hookupsCost).toBe(expectedHookups);
    expect(cl.costBreakdown.trunkExtensionCost).toBe(0);
    expect(cl.costBreakdown.treatmentOrTieInFixedCost).toBe(expectedPlant);
    expect(cl.costBreakdown.smaAllowanceCost).toBe(expectedSma);
    expect(cl.costBreakdown.engineeringMultiplier).toBe(ENGINEERING_CONTINGENCY_MULTIPLIER);
    expect(cl.clusterTotalCost).toBe(expectedTotal);
  });

  it('scales BOTH collection pipe and county sewer trunk extension by routing tortuosity and pipe multiplier', () => {
    const sewerLots: CesspoolRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...sampleTightCoastal,
      id: `CP-SEW-${i}`,
      tmk: `1410240${10 + i}`,
      lon: -157.695 + i * 0.00025,
      lat: 21.335 + (i % 2) * 0.00018,
      nearestSewerMainM: 120,
      nearestSewerDiameterIn: 8,
    }));
    const feasMap = new Map(sewerLots.map((l) => [l.id, evaluateParcelFeasibility(l)]));
    const opt = runClusterOptimization(sewerLots, feasMap, {
      maxSpacingMeters: 120,
      minClusterSize: 8,
      maxClusterSize: 55,
      priorityFilter: 'p1_p2',
      townFilter: 'ALL',
      targetBudgetMillions: 15,
    });
    expect(opt.clusters.length).toBe(1);
    const cl = opt.clusters[0];
    expect(cl.strategy).toBe('sewer_extension');

    const expectedTrunk = Math.round(
      Math.max(SEWER_TRUNK_MIN_LENGTH_M, 120 * SEWER_TRUNK_TORTUOSITY_FACTOR) *
        SEWER_TRUNK_UNIT_COST_PER_M
    );
    const expectedFixedTieIn = SEWER_TIEIN_FIXED_COST + cl.parcelCount * SEWER_TIEIN_PER_HOME_FEE;
    expect(cl.costBreakdown.trunkExtensionCost).toBe(expectedTrunk);
    expect(cl.costBreakdown.treatmentOrTieInFixedCost).toBe(expectedFixedTieIn);

    const baseCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, {
      tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
      pipeUnitCostMult: 1.0,
      nonPipeCostMult: 1.0,
      governanceLandAdderPerHome: 0,
    });
    expect(baseCap).toBe(cl.clusterTotalCost);

    // Double pipeUnitCostMult only -> delta must equal (collectionPipe + trunkExtension) * engMult
    const doublePipeCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, {
      tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
      pipeUnitCostMult: 2.0,
      nonPipeCostMult: 1.0,
      governanceLandAdderPerHome: 0,
    });
    const expectedPipeAndTrunkDelta = Math.round(
      (cl.costBreakdown.collectionPipeCost + cl.costBreakdown.trunkExtensionCost) *
        ENGINEERING_CONTINGENCY_MULTIPLIER
    );
    expect(Math.abs(doublePipeCap - baseCap - expectedPipeAndTrunkDelta)).toBeLessThanOrEqual(1);

    // Stress routing tortuosity to 1.45x: collection scales by 1.45/1.22 AND trunk scales by 1.45/1.15
    const stressTortCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, {
      tortuosityFactor: 1.45,
      trunkTortuosityFactor: 1.45,
      pipeUnitCostMult: 1.0,
      nonPipeCostMult: 1.0,
      governanceLandAdderPerHome: 0,
    });
    const expectedTortTotal = Math.round(
      (cl.costBreakdown.collectionPipeCost * (1.45 / BASE_ROUTING_TORTUOSITY_FACTOR) +
        cl.costBreakdown.trunkExtensionCost * (1.45 / SEWER_TRUNK_TORTUOSITY_FACTOR) +
        cl.costBreakdown.hookupsCost +
        cl.costBreakdown.treatmentOrTieInFixedCost +
        cl.costBreakdown.smaAllowanceCost) *
        ENGINEERING_CONTINGENCY_MULTIPLIER
    );
    expect(Math.abs(stressTortCap - expectedTortTotal)).toBeLessThanOrEqual(1);

    // Double nonPipeCostMult only -> trunkExtensionCost must NOT be scaled
    const doubleNonPipeCap = computeScenarioClusterCapital(cl.costBreakdown, cl.parcelCount, {
      tortuosityFactor: BASE_ROUTING_TORTUOSITY_FACTOR,
      trunkTortuosityFactor: SEWER_TRUNK_TORTUOSITY_FACTOR,
      pipeUnitCostMult: 1.0,
      nonPipeCostMult: 2.0,
      governanceLandAdderPerHome: 0,
    });
    const expectedNonPipeDelta = Math.round(
      (cl.costBreakdown.hookupsCost +
        cl.costBreakdown.treatmentOrTieInFixedCost +
        cl.costBreakdown.smaAllowanceCost) *
        ENGINEERING_CONTINGENCY_MULTIPLIER
    );
    expect(Math.abs(doubleNonPipeCap - baseCap - expectedNonPipeDelta)).toBeLessThanOrEqual(1);
  });

  it('verifies primary-source county sewer schedules, nominal-to-real escalation, balanced replacement cases, and 3-part delta accounting', () => {
    // Honolulu ENV exact sample bill verification (Jul 1, 2026: 6 kgal -> $107.42, 9 kgal -> $131.08; Jul 1, 2031: 6 kgal -> $164.47)
    const hon = COUNTY_SEWER_SCHEDULES.Honolulu;
    expect(computeMonthlySewerBillUsd(hon, hon.adoptedSteps[0], 6)).toBe(107.42);
    expect(computeMonthlySewerBillUsd(hon, hon.adoptedSteps[0], 9)).toBe(131.08);
    expect(computeMonthlySewerBillUsd(hon, hon.adoptedSteps[5], 6)).toBe(164.47);

    // Maui FY2027 Appendix B ($61 + $4.75/kgal capped at 9 kgal -> $89.50 at 6 kgal, $103.75 at 9+ kgal)
    const maui = COUNTY_SEWER_SCHEDULES.Maui;
    expect(computeMonthlySewerBillUsd(maui, maui.adoptedSteps[0], 6)).toBe(89.5);
    expect(computeMonthlySewerBillUsd(maui, maui.adoptedSteps[0], 9)).toBe(103.75);
    expect(computeMonthlySewerBillUsd(maui, maui.adoptedSteps[0], 15)).toBe(103.75);

    // Kauaʻi Bill 2874 flat ($91 FY27, $101 FY28) & Hawaiʻi County ($52 active, Bill 183 $63->$125)
    expect(COUNTY_SEWER_SCHEDULES.Kauai.adoptedSteps[0].monthlyBaseUsd).toBe(91);
    expect(COUNTY_SEWER_SCHEDULES.Kauai.adoptedSteps[1].monthlyBaseUsd).toBe(101);
    expect(COUNTY_SEWER_SCHEDULES.Hawaii.adoptedSteps[0].monthlyBaseUsd).toBe(52);
    expect(COUNTY_SEWER_SCHEDULES.Hawaii.proposedSteps?.[5].monthlyBaseUsd).toBe(125);

    // Scheduled escalation exceeds flat rates in real terms when nominal increases exceed 2.5% CPI
    expect(ASSUMED_ANNUAL_INFLATION_RATE).toBe(0.025);
    const honFlatPv = computeSewerUtilityPvPerHome({ county: 'Honolulu', ratePath: 'flat_rates', discountRate: 0.03 });
    const honSchedPv = computeSewerUtilityPvPerHome({ county: 'Honolulu', ratePath: 'scheduled_escalation', discountRate: 0.03 });
    const honEsc1Pv = computeSewerUtilityPvPerHome({ county: 'Honolulu', ratePath: 'scheduled_escalation', discountRate: 0.03, postScheduleRealEscalation: 0.01 });
    expect(honSchedPv).toBeGreaterThan(honFlatPv);
    expect(honEsc1Pv).toBeGreaterThan(honSchedPv);

    const biHeldPv = computeSewerUtilityPvPerHome({ county: 'Hawaii', ratePath: 'scheduled_escalation', discountRate: 0.03 });
    const biBill183Pv = computeSewerUtilityPvPerHome({ county: 'Hawaii', ratePath: 'scheduled_with_bill183', discountRate: 0.03 });
    expect(biBill183Pv).toBeGreaterThan(biHeldPv);

    // County-specific feasibility O&M & replacement ordering (low < mid < high)
    const oahuSewerLot: CesspoolRecord = { ...sampleTightCoastal, tmk: '141016018', nearestSewerMainM: 35 };
    const bigIslandSewerLot: CesspoolRecord = { ...sampleTightCoastal, tmk: '322016018', nearestSewerMainM: 35 };
    expect(evaluateParcelFeasibility(oahuSewerLot).recommendedIndividual.annualOmCost).toBe(
      COUNTY_ANNUAL_SEWER_UTILITY_USD.Honolulu
    );
    expect(evaluateParcelFeasibility(bigIslandSewerLot).recommendedIndividual.annualOmCost).toBe(
      COUNTY_ANNUAL_SEWER_UTILITY_USD.Hawaii
    );
    expect(presentValueReplacementSchedule(REPLACEMENT_SCHEDULES_BY_CASE.low.clusterStepPerHome, 0)).toBeLessThan(
      presentValueReplacementSchedule(REPLACEMENT_SCHEDULES_BY_CASE.mid.clusterStepPerHome, 0)
    );
    expect(presentValueReplacementSchedule(REPLACEMENT_SCHEDULES_BY_CASE.mid.clusterStepPerHome, 0)).toBeLessThan(
      presentValueReplacementSchedule(REPLACEMENT_SCHEDULES_BY_CASE.high.clusterStepPerHome, 0)
    );
    expect(presentValueReplacementSchedule(REPLACEMENT_SCHEDULE_ATU, 0, 30)).toBe(8000);
  });

  it('emits corner/central/symmetric scenarios, 30-yr lifecycle NPC at 0%/3%/5%, robustness tiers, and deterministic Monte Carlo', () => {
    const lots: CesspoolRecord[] = Array.from({ length: 10 }, (_, i) => ({
      ...sampleTightCoastal,
      id: `CP-SENS-${i}`,
      tmk: `1410230${10 + i}`,
      lon: -157.695 + i * 0.00025,
      lat: 21.335 + (i % 2) * 0.00018,
      nearestSewerMainM: 900,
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
    const sensA = computeClusterSensitivity([
      { cesspools: lots, feasibilityById: feasMap, clusters: opt.clusters },
    ]);
    const sensB = computeClusterSensitivity([
      { cesspools: lots, feasibilityById: feasMap, clusters: opt.clusters },
    ]);

    expect(sensA.clusteredParcels).toBe(10);
    expect(sensA.horizonYears).toBe(LIFECYCLE_HORIZON_YEARS);
    expect(sensA.scenarios.some((s) => s.id === 'puako_coastal_stress' && s.governanceLandAdderPerHome === 0)).toBe(true);
    expect(sensA.scenarios.some((s) => s.id === 'central_realistic' && s.scenarioKind === 'central')).toBe(true);
    expect(sensA.scenarios.some((s) => s.id === 'symmetric_plus15' && s.scenarioKind === 'symmetric')).toBe(true);
    expect(sensA.scenarios.some((s) => s.id === 'symmetric_plus30' && s.scenarioKind === 'symmetric')).toBe(true);
    expect(sensA.denominatorAudit.clusteredCesspoolSystems).toBe(10);
    expect(sensA.denominatorAudit.clusteredUniqueParcels).toBe(10);
    expect(
      sensA.enablementBreakdown.nitrogenComparison.incrementalWithoutHypotheticalStandaloneKgYr
    ).toBeGreaterThanOrEqual(
      sensA.enablementBreakdown.nitrogenComparison.incrementalNitrogenReductionKgYr
    );

    const severe = sensA.scenarios.find((s) => s.id === 'severe_stress')!;
    const base = sensA.scenarios.find((s) => s.id === 'base_midpoint')!;
    expect(severe.clusterTotalUsd).toBeGreaterThan(base.clusterTotalUsd);
    expect(base.clusterTotalUsd).toBe(opt.totalClusterCostAllClusters);

    // 30-year lifecycle NPC at 0%, 3%, 5%
    expect(presentValueAnnuityFactor(0, 30)).toBe(30);
    expect(presentValueAnnuityFactor(0.03, 30)).toBeLessThan(30);
    expect(presentValueAnnuityFactor(0.05, 30)).toBeLessThan(presentValueAnnuityFactor(0.03, 30));
    expect(base.lifecycleByDiscountRate.map((l) => l.discountRate)).toEqual([0, 0.03, 0.05]);
    expect(base.lifecycleByDiscountRate[0].standaloneNpcUsd).toBeGreaterThan(
      base.lifecycleByDiscountRate[1].standaloneNpcUsd
    );
    expect(base.lifecycleByDiscountRate[1].standaloneNpcUsd).toBeGreaterThan(
      base.lifecycleByDiscountRate[2].standaloneNpcUsd
    );

    // Deterministic Monte Carlo across repeated runs with default seed
    expect(sensA.monteCarlo.draws).toBe(2000);
    expect(sensA.monteCarlo.capitalSavings).toEqual(sensB.monteCarlo.capitalSavings);
    expect(sensA.monteCarlo.capitalSavings.p10SavingsUsd).toBeLessThanOrEqual(
      sensA.monteCarlo.capitalSavings.medianSavingsUsd
    );
    expect(sensA.monteCarlo.capitalSavings.medianSavingsUsd).toBeLessThanOrEqual(
      sensA.monteCarlo.capitalSavings.p90SavingsUsd
    );

    // Robustness tier counts match cluster count
    const tierSum = Object.values(sensA.robustnessCounts).reduce((a, b) => a + b, 0);
    expect(tierSum).toBe(opt.clusters.length);
    expect(opt.clusters[0].savingScenarioIds.length).toBeGreaterThan(0);

    // Item 5 lifecycle sensitivity matrix & exact 3-part delta accounting
    expect(sensA.lifecycleAnalysis.matrixAt3Pct.length).toBe(9);
    for (const row of sensA.lifecycleAnalysis.matrixAt3Pct) {
      expect(row.sewerBillsDeltaUsd + row.omServiceDeltaUsd + row.replacementDeltaUsd).toBe(
        row.lifecycleMinusCapitalDeltaUsd
      );
      expect(row.baseMidpointCapitalSavingsUsd + row.lifecycleMinusCapitalDeltaUsd).toBe(
        row.baseMidpointNpcSavingsUsd
      );
    }

    // Decentralized cluster O&M sensitivity ($300 < $360 < $600 -> higher O&M reduces savings)
    expect(sensA.lifecycleAnalysis.clusterOmRowsAt3Pct.length).toBe(6);
    const omLow = sensA.lifecycleAnalysis.clusterOmRowsAt3Pct.find(
      (r) => r.ratePath === 'scheduled_escalation' && r.clusterOmCase === 'low'
    )!;
    const omMid = sensA.lifecycleAnalysis.clusterOmRowsAt3Pct.find(
      (r) => r.ratePath === 'scheduled_escalation' && r.clusterOmCase === 'mid'
    )!;
    const omHigh = sensA.lifecycleAnalysis.clusterOmRowsAt3Pct.find(
      (r) => r.ratePath === 'scheduled_escalation' && r.clusterOmCase === 'high'
    )!;
    expect(omLow.baseMidpointNpcSavingsUsd).toBeGreaterThan(omMid.baseMidpointNpcSavingsUsd);
    expect(omMid.baseMidpointNpcSavingsUsd).toBeGreaterThan(omHigh.baseMidpointNpcSavingsUsd);
    expect(sensA.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmBaseNpcMinUsd).toBeLessThanOrEqual(
      omHigh.baseMidpointNpcSavingsUsd
    );
    expect(sensA.lifecycleAnalysis.coreRangeAt3Pct.withClusterOmBaseNpcMaxUsd).toBeGreaterThanOrEqual(
      omLow.baseMidpointNpcSavingsUsd
    );
    expect(sensA.lifecycleAnalysis.costPerspectiveNote).toContain('ratepayer');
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
    expect(summary.clusters[0].maxMstEdgeM).toBeLessThanOrEqual(120);
    expect(summary.clusters[0].hull.length).toBeGreaterThanOrEqual(4);
  });

  it('preserves strict maxSpacingMeters connectivity when partitioning a 56-point U-shaped component', () => {
    // Reproduces the 56-point U-shaped component spaced 100 m apart with maxSpacingMeters=120, maxClusterSize=55:
    // Left arm: 25 points going south, bottom bar: 6 points going east, right arm: 25 points going north.
    const degLat100m = 100 / 111320;
    const degLon100m = 100 / (111320 * Math.cos((21.41 * Math.PI) / 180));
    const coords: [number, number][] = [];
    const baseLon = -157.8;
    const baseLat = 21.45;
    // Left arm going south (y = 24 down to 0 at x = 0): 25 points
    for (let i = 24; i >= 0; i--) coords.push([baseLon, baseLat + i * degLat100m]);
    // Bottom bar going east (x = 1 to 6 at y = 0): 6 points
    for (let x = 1; x <= 6; x++) coords.push([baseLon + x * degLon100m, baseLat]);
    // Right arm going north (y = 1 to 25 at x = 6): 25 points
    for (let y = 1; y <= 25; y++) coords.push([baseLon + 6 * degLon100m, baseLat + y * degLat100m]);
    expect(coords.length).toBe(56);

    const uLots: CesspoolRecord[] = coords.map(([lon, lat], i) => ({
      ...sampleTightCoastal,
      id: `CP-U-${i}`,
      tmk: `147099${String(i + 1).padStart(3, '0')}`,
      lon,
      lat,
    }));
    const feasMap = new Map(uLots.map((cp) => [cp.id, evaluateParcelFeasibility(cp)]));
    const opt = runClusterOptimization(uLots, feasMap, {
      maxSpacingMeters: 120,
      minClusterSize: 8,
      maxClusterSize: 55,
      priorityFilter: 'p1_p2',
      townFilter: 'ALL',
      targetBudgetMillions: 15,
    });

    expect(opt.clusterCount).toBe(2);
    expect(opt.clusteredParcels).toBe(56);
    for (const cl of opt.clusters) {
      expect(cl.parcelCount).toBe(28);
      expect(cl.maxMstEdgeM).toBeLessThanOrEqual(120);
      for (const [a, b] of cl.mstEdges) {
        expect(fastDistanceMeters(a[0], a[1], b[0], b[1])).toBeLessThanOrEqual(120.1);
      }
    }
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
      for (const cl of summary.clusters) {
        expect(cl.maxMstEdgeM).toBeLessThanOrEqual(120.05);
      }
    }
  );
});
