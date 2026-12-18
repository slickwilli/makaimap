/**
 * Single source of truth for MakaiMap conceptual engineering, routing, O&M,
 * county sewer rate schedules, lifecycle discounting, replacement schedules,
 * and parameter-sweep sensitivity assumptions.
 *
 * IMPORTANT: All cost, O&M, routing, replacement, and distribution parameters
 * below are preliminary planning benchmarks / placeholders — NOT engineering-grade
 * construction estimates or regulatory determinations.
 */

import type { HawaiiCounty } from '../types/cesspool';

// --- Collection & Routing Constants ---

/** Conceptual street/easement detour multiplier over Euclidean MST (placeholder benchmark). */
export const BASE_ROUTING_TORTUOSITY_FACTOR = 1.22;

/** Conceptual 2026 Hawaiʻi low-pressure STEP collection pipe unit cost in $/m (placeholder benchmark). */
export const STEP_PIPE_UNIT_COST_PER_M = 165;

/** Conceptual 2026 Hawaiʻi gravity sewer collection pipe unit cost in $/m (placeholder benchmark). */
export const GRAVITY_PIPE_UNIT_COST_PER_M = 260;

/** Conceptual 2026 per-home STEP tank, pump, and lateral hookup cost in $ (placeholder benchmark). */
export const STEP_HOOKUP_COST_PER_HOME = 10500;

/** Conceptual 2026 per-home gravity lateral hookup cost in $ (placeholder benchmark). */
export const GRAVITY_HOOKUP_COST_PER_HOME = 9000;

// --- Sewer Trunk Extension & Decentralized Plant Constants ---

/** Conceptual street-routing multiplier from cluster edge to nearest sewer main (placeholder benchmark). */
export const SEWER_TRUNK_TORTUOSITY_FACTOR = 1.15;

/** Minimum modeled sewer trunk tie-in length in meters (placeholder benchmark). */
export const SEWER_TRUNK_MIN_LENGTH_M = 25;

/** Conceptual 2026 county sewer main extension trunk cost in $/m (placeholder benchmark). */
export const SEWER_TRUNK_UNIT_COST_PER_M = 340;

/** Conceptual fixed manhole/connection allowance for municipal sewer extension in $ (placeholder benchmark). */
export const SEWER_TIEIN_FIXED_COST = 65000;

/** Conceptual per-home municipal wastewater facility/capacity tie-in fee in $ (placeholder benchmark). */
export const SEWER_TIEIN_PER_HOME_FEE = 3400;

/** Conceptual fixed base cost for a decentralized neighborhood MBR/media treatment plant in $ (placeholder benchmark). */
export const DECENTRALIZED_PLANT_FIXED_COST = 95000;

/** Conceptual per-home capacity scaling cost for a decentralized neighborhood plant in $ (placeholder benchmark). */
export const DECENTRALIZED_PLANT_PER_HOME_COST = 4600;

/** Conceptual Coastal Special Management Area (SMA) permitting allowance per cluster in $ (placeholder benchmark). */
export const CLUSTER_SMA_PERMIT_ALLOWANCE = 18000;

/** Conceptual 15% civil engineering, design, and construction contingency multiplier (placeholder benchmark). */
export const ENGINEERING_CONTINGENCY_MULTIPLIER = 1.15;

// --- Annual O&M Service Costs & Lifecycle Discounting ---

/** Conceptual annual routine O&M for conventional septic (3–5 yr pumping amortized) in $/yr/home (placeholder benchmark). */
export const ANNUAL_OM_CONVENTIONAL_SEPTIC = 175;

/** Conceptual annual routine O&M for residential ATU (power + DOH-mandated service contract) in $/yr/home (placeholder benchmark). */
export const ANNUAL_OM_ATU = 550;

/** Conceptual annual routine O&M for a decentralized neighborhood cluster system in $/yr/home (mid placeholder; see CLUSTER_OM_ANNUAL_BY_CASE for low/mid/high range). */
export const ANNUAL_OM_CLUSTER_PER_HOME = 360;

export type ClusterOmCaseId = 'low' | 'mid' | 'high';

/**
 * Low / Mid / High annual routine O&M benchmarks for decentralized cluster plants ($/yr/home, placeholders).
 * Captures uncertainty in RME administration, certified operator visits, energy, and DOH compliance sampling:
 * low ($300/yr = $25/mo), mid ($360/yr = $30/mo), high ($600/yr = $50/mo, above residential ATU routine service).
 */
export const CLUSTER_OM_ANNUAL_BY_CASE: Record<ClusterOmCaseId, number> = {
  /** Optimistic shared RME/STEP O&M per home ($25/mo placeholder). */
  low: 300,
  /** Baseline shared cluster O&M per home ($30/mo placeholder). */
  mid: 360,
  /** Upper-bound RME + certified operator + energy + compliance monitoring ($50/mo placeholder). */
  high: 600,
};

/** Standard 30-year wastewater infrastructure lifecycle analysis horizon in years (EPA/CWSRF planning convention). */
export const LIFECYCLE_HORIZON_YEARS = 30;

/** Default real discount rate (3%) for net present cost calculations (OMB Circular A-94 / EPA water infrastructure benchmark). */
export const DEFAULT_REAL_DISCOUNT_RATE = 0.03;

/** Set of real discount rates (0%, 3%, 5%) reported side by side in lifecycle sensitivity outputs. */
export const SENSITIVITY_DISCOUNT_RATES = [0, 0.03, 0.05] as const;

/** Stated annual general inflation assumption (2.5%/yr placeholder) used to deflate nominal adopted/proposed sewer schedules into constant FY2027 real dollars. */
export const ASSUMED_ANNUAL_INFLATION_RATE = 0.025;

/** Default real annual sewer rate escalation after the final adopted/proposed step (0%/yr = constant real dollars). */
export const DEFAULT_POST_SCHEDULE_REAL_ESCALATION = 0.0;

/** Post-schedule real annual sewer rate escalation cases evaluated in sensitivity tables (0%, 1%, 2%/yr). */
export const POST_SCHEDULE_REAL_ESCALATION_RATES = [0.0, 0.01, 0.02] as const;

// --- Sourced County Sewer Rate Schedules & Consistent Household Usage Benchmarks ---

export type SewerUsageBenchmarkId = 'low' | 'median' | 'high';

/**
 * Consistent single-family monthly water consumption benchmarks (in kgal/mo) applied
 * across metered counties (Honolulu & Maui); Kauaʻi and Hawaiʻi County bill residential flat rates.
 * Source: Honolulu ENV sewer-fee-rates portal (https://www.honolulu.gov/env/sewer-fee-rates/, retrieved 2026-12-15)
 * reports median single-family use at 6,000 gal/mo (50% <= 6 kgal) and ~70% <= 9,000 gal/mo;
 * Maui County Appendix B caps residential sewer volume billing at 9,000 gal/mo.
 */
export const SEWER_USAGE_BENCHMARKS_KGAL: Record<SewerUsageBenchmarkId, number> = {
  /** Low-use residential sample column on Honolulu ENV rate table (4,000 gal/mo). */
  low: 4.0,
  /** Primary default: Oʻahu median single-family monthly water consumption per Honolulu ENV (6,000 gal/mo). */
  median: 6.0,
  /** High-use benchmark: ~70th percentile on Honolulu ENV and residential billing cap in Maui County Appendix B (9,000 gal/mo). */
  high: 9.0,
};

/** Default single-family monthly water usage benchmark (6.0 kgal/mo median). */
export const DEFAULT_SEWER_USAGE_BENCHMARK: SewerUsageBenchmarkId = 'median';

export type SewerRatePathId = 'flat_rates' | 'scheduled_escalation' | 'scheduled_with_bill183';

export interface CountySewerRateStep {
  /** 1-indexed model year when this nominal rate takes effect (Year 1 = FY2027 / Jul 2026–Jun 2027). */
  modelYear: number;
  /** Fiscal/calendar effective label for auditability. */
  effectiveLabel: string;
  /** Fixed monthly base (or flat) charge in nominal $/month. */
  monthlyBaseUsd: number;
  /** Metered volumetric charge in nominal $/1,000 gallons (0 for flat-rate counties). */
  volumetricPerKgalUsd: number;
}

export interface CountySewerScheduleSpec {
  county: HawaiiCounty;
  billingModel: 'metered_irrigation_credit_rounded' | 'metered_capped' | 'flat';
  /** Irrigation credit fraction (e.g. 0.20 in Honolulu) before rounding to whole kgal. */
  irrigationCreditFraction?: number;
  /** Monthly billed consumption ceiling in kgal (e.g. 9 kgal in Maui). */
  usageCapKgal?: number;
  /** Primary public source URL and retrieval date. */
  sourceUrl: string;
  retrievedDate: string;
  /** Status note (adopted vs pending/placeholder). */
  statusNote: string;
  /** Adopted nominal schedule steps starting at Year 1 (FY2027, Jul 2026). */
  adoptedSteps: readonly CountySewerRateStep[];
  /** Optional proposed (unadopted) alternative schedule steps (e.g., Hawaiʻi County Bill 183 Draft 2). */
  proposedSteps?: readonly CountySewerRateStep[];
}

/**
 * Primary-source FY2027–FY2032 county single-family residential sewer schedules.
 * Cost-perspective note: Capital figures represent project engineering cost, whereas
 * municipal sewer bills represent homeowner ratepayer bills (which bundle O&M and
 * systemwide capital recovery, and in General-Fund-subsidized counties like Hawaiʻi
 * County's active $52/mo rate understate full utility/county cost).
 */
export const COUNTY_SEWER_SCHEDULES: Record<HawaiiCounty, CountySewerScheduleSpec> = {
  Honolulu: {
    county: 'Honolulu',
    billingModel: 'metered_irrigation_credit_rounded',
    irrigationCreditFraction: 0.2,
    sourceUrl: 'https://www.honolulu.gov/env/sewer-fee-rates/',
    retrievedDate: '2026-12-15',
    statusNote:
      'Adopted multi-year schedule through Jul 1, 2031. ENV applies a 20% irrigation credit and rounds billed volume to whole kgal: 6 kgal -> 5 billed kgal ($107.42/mo Jul 2026); 9 kgal -> 7 billed kgal ($131.08/mo Jul 2026; unrounded 7.2 kgal would be $133.45/mo).',
    adoptedSteps: [
      { modelYear: 1, effectiveLabel: 'Jul 1, 2026 (FY27)', monthlyBaseUsd: 48.27, volumetricPerKgalUsd: 11.83 },
      { modelYear: 2, effectiveLabel: 'Jul 1, 2027 (FY28)', monthlyBaseUsd: 52.37, volumetricPerKgalUsd: 12.83 },
      { modelYear: 3, effectiveLabel: 'Jul 1, 2028 (FY29)', monthlyBaseUsd: 57.08, volumetricPerKgalUsd: 13.99 },
      { modelYear: 4, effectiveLabel: 'Jul 1, 2029 (FY30)', monthlyBaseUsd: 62.22, volumetricPerKgalUsd: 15.24 },
      { modelYear: 5, effectiveLabel: 'Jul 1, 2030 (FY31)', monthlyBaseUsd: 67.82, volumetricPerKgalUsd: 16.62 },
      { modelYear: 6, effectiveLabel: 'Jul 1, 2031 (FY32)', monthlyBaseUsd: 73.92, volumetricPerKgalUsd: 18.11 },
    ],
  },
  Maui: {
    county: 'Maui',
    billingModel: 'metered_capped',
    usageCapKgal: 9.0,
    sourceUrl: 'https://www.mauicounty.gov/ (FY2027 Budget Appendix B — Sewer Fund Rates & Fees)',
    retrievedDate: '2026-12-15',
    statusNote:
      'Adopted FY2027 Appendix B single-family metered schedule: $61.00/mo base + $4.75/kgal capped at 9 kgal ($89.50/mo at 6 kgal; $103.75/mo at 9 kgal cap; non-county-water flat $75.50/mo). No adopted FY2028+ schedule yet.',
    adoptedSteps: [
      { modelYear: 1, effectiveLabel: 'Jul 1, 2026 (FY27)', monthlyBaseUsd: 61.0, volumetricPerKgalUsd: 4.75 },
    ],
  },
  Kauai: {
    county: 'Kauai',
    billingModel: 'flat',
    sourceUrl: 'https://www.kauai.gov/ (County Code Ch. 25 / Bill No. 2874 — 5-yr 11%/yr phase-in)',
    retrievedDate: '2026-12-15',
    statusNote:
      'Adopted flat single-family residential monthly charge under Bill 2874: $82/mo FY26, $91/mo FY27 (Year 1), $101/mo FY28 (Year 2, final adopted step). Note: direct ordinance PDF URL returned HTML 404; figures corroborated across kauai.gov notices and county code summaries.',
    adoptedSteps: [
      { modelYear: 1, effectiveLabel: 'Jul 1, 2026 (FY27)', monthlyBaseUsd: 91.0, volumetricPerKgalUsd: 0 },
      { modelYear: 2, effectiveLabel: 'Jul 1, 2027 (FY28)', monthlyBaseUsd: 101.0, volumetricPerKgalUsd: 0 },
    ],
  },
  Hawaii: {
    county: 'Hawaii',
    billingModel: 'flat',
    sourceUrl: 'https://www.hawaiicounty.gov/ (DEM Wastewater Division active rate & proposed Bill 183 Draft 2)',
    retrievedDate: '2026-12-15',
    statusNote:
      'Active 2026 single-unit residential flat rate is $52.00/mo. Proposed Bill 183 Draft 2 ($63/mo in 2027 rising to $125/mo in 2031) was postponed/delayed by County Council and is NOT adopted; modeled only as a separate named scenario.',
    adoptedSteps: [
      { modelYear: 1, effectiveLabel: 'Active 2026 schedule', monthlyBaseUsd: 52.0, volumetricPerKgalUsd: 0 },
    ],
    proposedSteps: [
      { modelYear: 1, effectiveLabel: '2026 baseline', monthlyBaseUsd: 52.0, volumetricPerKgalUsd: 0 },
      { modelYear: 2, effectiveLabel: 'Jan 1, 2027 (Bill 183 prop.)', monthlyBaseUsd: 63.0, volumetricPerKgalUsd: 0 },
      { modelYear: 3, effectiveLabel: 'Jan 1, 2028 (Bill 183 prop.)', monthlyBaseUsd: 76.0, volumetricPerKgalUsd: 0 },
      { modelYear: 4, effectiveLabel: 'Jan 1, 2029 (Bill 183 prop.)', monthlyBaseUsd: 91.0, volumetricPerKgalUsd: 0 },
      { modelYear: 5, effectiveLabel: 'Jan 1, 2030 (Bill 183 prop.)', monthlyBaseUsd: 108.0, volumetricPerKgalUsd: 0 },
      { modelYear: 6, effectiveLabel: 'Jan 1, 2031 (Bill 183 prop.)', monthlyBaseUsd: 125.0, volumetricPerKgalUsd: 0 },
    ],
  },
};

/** Computes the exact nominal monthly single-family sewer bill for a county step at `usageKgal`. */
export function computeMonthlySewerBillUsd(
  spec: CountySewerScheduleSpec,
  step: CountySewerRateStep,
  usageKgal: number
): number {
  if (spec.billingModel === 'flat') {
    return step.monthlyBaseUsd;
  }
  if (spec.billingModel === 'metered_irrigation_credit_rounded') {
    // Honolulu ENV bills whole kgal after 20% irrigation credit (matches published sample bills table to the penny)
    const billableKgal = Math.round(usageKgal * (1 - (spec.irrigationCreditFraction ?? 0.2)));
    return Math.round((step.monthlyBaseUsd + billableKgal * step.volumetricPerKgalUsd) * 100) / 100;
  }
  // Maui County metered with residential ceiling cap
  const cappedKgal = Math.min(usageKgal, spec.usageCapKgal ?? 9.0);
  return Math.round((step.monthlyBaseUsd + cappedKgal * step.volumetricPerKgalUsd) * 100) / 100;
}

/**
 * Computes the Year-1 (FY2027) annual residential sewer utility bill for a county
 * at the specified monthly usage benchmark (default 6.0 kgal/mo median).
 */
export function getCountyYear1AnnualSewerUtility(
  county: HawaiiCounty,
  usageBenchmark: SewerUsageBenchmarkId = DEFAULT_SEWER_USAGE_BENCHMARK
): number {
  const spec = COUNTY_SEWER_SCHEDULES[county];
  const usageKgal = SEWER_USAGE_BENCHMARKS_KGAL[usageBenchmark];
  return Math.round(computeMonthlySewerBillUsd(spec, spec.adoptedSteps[0], usageKgal) * 12);
}

/**
 * Year-1 (FY2027) annual municipal sewer utility bills at the default 6.0 kgal/mo median usage benchmark:
 * Honolulu $1,289/yr ($107.42/mo), Maui $1,074/yr ($89.50/mo), Kauaʻi $1,092/yr ($91.00/mo), Hawaiʻi County $624/yr ($52.00/mo).
 */
export const COUNTY_ANNUAL_SEWER_UTILITY_USD: Record<HawaiiCounty, number> = {
  Honolulu: getCountyYear1AnnualSewerUtility('Honolulu', 'median'),
  Maui: getCountyYear1AnnualSewerUtility('Maui', 'median'),
  Kauai: getCountyYear1AnnualSewerUtility('Kauai', 'median'),
  Hawaii: getCountyYear1AnnualSewerUtility('Hawaii', 'median'),
};

/** Fallback statewide annual municipal sewer utility bill at 6.0 kgal/mo median (Honolulu Year-1 default). */
export const ANNUAL_OM_SEWER_UTILITY_PER_HOME = COUNTY_ANNUAL_SEWER_UTILITY_USD.Honolulu;

/** Derives Hawaiʻi county from the 1st digit (Division) of a 9-digit TMK (1=Honolulu, 2=Maui, 3=Hawaii, 4=Kauai). */
export function countyFromTmk(tmk: string): HawaiiCounty {
  const d = (tmk || '').replace(/\D/g, '')[0];
  if (d === '2') return 'Maui';
  if (d === '3') return 'Hawaii';
  if (d === '4') return 'Kauai';
  return 'Honolulu';
}

/** Returns Year-1 (FY2027) annual municipal sewer utility charge at the median 6.0 kgal/mo benchmark. */
export function getCountyAnnualSewerUtility(
  county: HawaiiCounty,
  usageBenchmark: SewerUsageBenchmarkId = DEFAULT_SEWER_USAGE_BENCHMARK
): number {
  return getCountyYear1AnnualSewerUtility(county, usageBenchmark);
}

/**
 * Computes the present value (in constant FY2027 real dollars) of a 30-year municipal
 * sewer utility bill stream for a single home in `county`, applying:
 * - flat Year-1 real rate (`flat_rates`), OR
 * - adopted multi-year nominal schedule deflated at `inflationRate` (`scheduled_escalation`), OR
 * - adopted schedules + proposed Hawaiʻi County Bill 183 (`scheduled_with_bill183`),
 * followed by `postScheduleRealEscalation` after the final scheduled step year.
 */
export function computeSewerUtilityPvPerHome(args: {
  county: HawaiiCounty;
  ratePath: SewerRatePathId;
  usageBenchmark?: SewerUsageBenchmarkId;
  discountRate: number;
  postScheduleRealEscalation?: number;
  inflationRate?: number;
  horizonYears?: number;
}): number {
  const spec = COUNTY_SEWER_SCHEDULES[args.county];
  const usageKgal = SEWER_USAGE_BENCHMARKS_KGAL[args.usageBenchmark ?? DEFAULT_SEWER_USAGE_BENCHMARK];
  const horizon = args.horizonYears ?? LIFECYCLE_HORIZON_YEARS;
  const infl = args.inflationRate ?? ASSUMED_ANNUAL_INFLATION_RATE;
  const postEsc = args.postScheduleRealEscalation ?? DEFAULT_POST_SCHEDULE_REAL_ESCALATION;
  const r = args.discountRate;

  const steps =
    args.ratePath === 'flat_rates'
      ? [spec.adoptedSteps[0]]
      : args.ratePath === 'scheduled_with_bill183' && spec.proposedSteps
        ? spec.proposedSteps
        : spec.adoptedSteps;

  const lastStep = steps[steps.length - 1];
  const lastStepYear = lastStep.modelYear;
  const lastStepNominalAnnual = computeMonthlySewerBillUsd(spec, lastStep, usageKgal) * 12;
  const lastStepRealAnnual = lastStepNominalAnnual / (1 + infl) ** (lastStepYear - 1);

  let pv = 0;
  for (let year = 1; year <= horizon; year++) {
    let realAnnualUsd: number;
    if (args.ratePath === 'flat_rates') {
      realAnnualUsd = computeMonthlySewerBillUsd(spec, steps[0], usageKgal) * 12;
    } else if (year <= lastStepYear) {
      // Find the active step for this model year
      let active = steps[0];
      for (const st of steps) {
        if (st.modelYear <= year) active = st;
      }
      const nominalAnnual = computeMonthlySewerBillUsd(spec, active, usageKgal) * 12;
      realAnnualUsd = nominalAnnual / (1 + infl) ** (year - 1);
    } else {
      realAnnualUsd = lastStepRealAnnual * (1 + postEsc) ** (year - lastStepYear);
    }
    pv += r <= 0 ? realAnnualUsd : realAnnualUsd / (1 + r) ** year;
  }
  return pv;
}

// --- Balanced 30-Year Mechanical Replacement Schedules (Low / Mid / High) ---

export type ReplacementCaseId = 'low' | 'mid' | 'high';

export interface ReplacementEvent {
  year: number;
  costUsd: number;
}

/**
 * Balanced Low / Mid / High 30-year replacement schedules across all wastewater technologies.
 * Service-life basis: U.S. EPA decentralized wastewater present-worth guidance & manufacturer specs
 * (MBR membranes: 5–10 yr; continuous-duty blowers: 5–10 yr; Orenco/residential STEP effluent pumps: 10–15 yr;
 * ATU pumps/controls: 10–15 yr). Dollar amounts per event are Hawaiʻi planning placeholders.
 */
export const REPLACEMENT_SCHEDULES_BY_CASE: Record<
  ReplacementCaseId,
  {
    conventionalSeptic: readonly ReplacementEvent[];
    atu: readonly ReplacementEvent[];
    clusterStepPerHome: readonly ReplacementEvent[];
    clusterGravityPerHome: readonly ReplacementEvent[];
    sewerExtensionPerHome: readonly ReplacementEvent[];
  }
> = {
  low: {
    /** Low placeholder: passive gravity septic minor baffle/riser rehab at Yr 20 ($1,000 undiscounted). */
    conventionalSeptic: [{ year: 20, costUsd: 1000 }],
    /** Low placeholder: longer-lived ATU blower/pump/control cycles at Yr 10 & 20 ($5,500 undiscounted). */
    atu: [
      { year: 10, costUsd: 2500 },
      { year: 20, costUsd: 3000 },
    ],
    /** Low placeholder: 10-yr media/membrane & blower reserve + 20-yr STEP pump cycle ($3,600/home undiscounted). */
    clusterStepPerHome: [
      { year: 10, costUsd: 1600 },
      { year: 20, costUsd: 2000 },
    ],
    /** Low placeholder: 10-yr shared media/membrane & blower reserve, no home pumps ($2,400/home undiscounted). */
    clusterGravityPerHome: [
      { year: 10, costUsd: 1200 },
      { year: 20, costUsd: 1200 },
    ],
    /** County sewer extensions carry $0 direct homeowner replacement (bundled in monthly utility bills). */
    sewerExtensionPerHome: [],
  },
  mid: {
    /** Mid placeholder: passive conventional septic baffle/riser/d-box rehab at Yr 20 ($1,500 undiscounted). */
    conventionalSeptic: [{ year: 20, costUsd: 1500 }],
    /** Mid placeholder: residential ATU blower, effluent pump & control panel replacements at Yr 10 & 20 ($8,000 undiscounted). */
    atu: [
      { year: 10, costUsd: 3500 },
      { year: 20, costUsd: 4500 },
    ],
    /** Mid placeholder: shared MBR membrane/blower cycles (Yr 10 & 20, $2,400/home) + residential STEP pump (Yr 15, $1,800/home) = $6,600/home undiscounted. */
    clusterStepPerHome: [
      { year: 10, costUsd: 2400 },
      { year: 15, costUsd: 1800 },
      { year: 20, costUsd: 2400 },
    ],
    /** Mid placeholder: shared MBR membrane/blower cycles at Yr 10 & 20 without home STEP pumps ($4,400/home undiscounted). */
    clusterGravityPerHome: [
      { year: 10, costUsd: 2200 },
      { year: 20, costUsd: 2200 },
    ],
    /** County sewer extensions carry $0 direct homeowner replacement (bundled in monthly utility bills). */
    sewerExtensionPerHome: [],
  },
  high: {
    /** High placeholder: passive septic minor rehab + distribution box/access updates at Yr 15 & 25 ($3,000 undiscounted). */
    conventionalSeptic: [
      { year: 15, costUsd: 1500 },
      { year: 25, costUsd: 1500 },
    ],
    /** High placeholder: 8-yr blower/pump/control replacement cadence on coastal/humid Hawaiʻi ATUs ($11,200 undiscounted). */
    atu: [
      { year: 8, costUsd: 3200 },
      { year: 16, costUsd: 4200 },
      { year: 24, costUsd: 3800 },
    ],
    /** High placeholder: 8-yr MBR membrane/blower cycles ($2,600/home × 3) + Yr 15 STEP pump ($2,200/home) = $10,000/home undiscounted. */
    clusterStepPerHome: [
      { year: 8, costUsd: 2600 },
      { year: 15, costUsd: 2200 },
      { year: 16, costUsd: 2600 },
      { year: 24, costUsd: 2600 },
    ],
    /** High placeholder: 8-yr MBR membrane/blower cycles ($2,400/home × 3) without home STEP pumps ($7,200/home undiscounted). */
    clusterGravityPerHome: [
      { year: 8, costUsd: 2400 },
      { year: 16, costUsd: 2400 },
      { year: 24, costUsd: 2400 },
    ],
    /** County sewer extensions carry $0 direct homeowner replacement (bundled in monthly utility bills). */
    sewerExtensionPerHome: [],
  },
};

/** Default (mid) replacement schedule exports for backward compatibility. */
export const REPLACEMENT_SCHEDULE_CONVENTIONAL_SEPTIC = REPLACEMENT_SCHEDULES_BY_CASE.mid.conventionalSeptic;
export const REPLACEMENT_SCHEDULE_ATU = REPLACEMENT_SCHEDULES_BY_CASE.mid.atu;
export const REPLACEMENT_SCHEDULE_CLUSTER_STEP_PER_HOME = REPLACEMENT_SCHEDULES_BY_CASE.mid.clusterStepPerHome;
export const REPLACEMENT_SCHEDULE_CLUSTER_GRAVITY_PER_HOME = REPLACEMENT_SCHEDULES_BY_CASE.mid.clusterGravityPerHome;
export const REPLACEMENT_SCHEDULE_SEWER_EXTENSION_PER_HOME = REPLACEMENT_SCHEDULES_BY_CASE.mid.sewerExtensionPerHome;

// --- Stress Scenario Institutional & Market Adders ---

/** Moderate stress placeholder for land acquisition, easements, and RME governance setup in $/home (placeholder assumption). */
export const MODERATE_LAND_RME_ADDER_PER_HOME = 5000;

/** Severe stress placeholder for land acquisition, easements, and RME governance setup in $/home (placeholder assumption). */
export const SEVERE_LAND_RME_ADDER_PER_HOME = 8500;

/** Illustrative central benchmark placeholder for land, easements, and RME governance setup in $/home (placeholder assumption). */
export const CENTRAL_LAND_RME_ADDER_PER_HOME = 3500;

// --- Puakō-Derived Coastal Basalt Construction Stress Scenario Constants ---
// Anchored to verbatim AQUA Engineering 2015 Puakō PER Tables 6 & 7 ($7,101,000 collection + $1,915,700 treatment =
// $9,016,700 excl. land/leasing across 159 developed lots; 11,500 LF mains @ $180/LF + 7,950 LF laterals @ $160/LF +
// $414k asphalt restoration + $1.21M E-One/Orenco pumps + $477k electrical + 30% contingency; ENR CCI 1.42x -> $80.5k/lot in 2026$).
// Used ONLY as a dedicated locally elevated coastal-basalt stress test — NOT a global statewide recalibration.

/** Puakō-derived coastal volcanic/basalt routing tortuosity stress multiplier (1.35x; preserves statewide base 1.22x). */
export const PUAKO_COASTAL_TORTUOSITY_FACTOR = 1.35;

/** Puakō-derived coastal basalt trenching & pavement-restoration pipe unit-cost multiplier (2.50x; conservative vs. Puakō 5.45x all-in pipe+paving because laterals are partially in MakaiMap hookups). */
export const PUAKO_COASTAL_PIPE_COST_MULT = 2.5;

/** Puakō-derived commercial-grade E-One pumps, electrical, 30% contingency, and coastal R-1 plant non-pipe multiplier (2.00x; mirrors AQUA E-One hookup 2.18x direct / 2.46x w/ 30% contingency). */
export const PUAKO_COASTAL_NON_PIPE_COST_MULT = 2.0;

/** Land acquisition & leasing adder in Puakō coastal stress ($0/home, matching AQUA PER's explicit exclusion of land acquisition/leasing). */
export const PUAKO_COASTAL_LAND_RME_ADDER_PER_HOME = 0;

// --- Seeded Parameter Sweep Constants (Placeholder Assumptions) ---

/** Deterministic Mulberry32 PRNG seed for reproducible parameter-sweep sensitivity draws. */
export const MONTE_CARLO_SEED = 20261215;

/** Number of parameter-sweep simulation draws (2,000 draws; fast & reproducible). */
export const MONTE_CARLO_DRAWS = 2000;

export interface TriangularRange {
  min: number;
  mode: number;
  max: number;
  rationale: string;
}

/**
 * Explicit triangular input ranges for seeded uniform-parameter sensitivity sweep.
 * All ranges are stated planning assumptions / placeholders, not empirical posterior distributions.
 */
export const MONTE_CARLO_DISTRIBUTIONS: {
  standalonePosition: TriangularRange;
  tortuosityFactor: TriangularRange;
  pipeUnitCostMult: TriangularRange;
  nonPipeCostMult: TriangularRange;
  governanceLandAdderPerHome: TriangularRange;
  sharedInflationMult: TriangularRange;
} = {
  standalonePosition: {
    min: 0.0,
    mode: 0.5,
    max: 1.0,
    rationale: 'Interpolates parcel standalone cost from costLow (0) through costMid (0.5) to costHigh (1.0) (assumption).',
  },
  tortuosityFactor: {
    min: 1.15,
    mode: 1.25,
    max: 1.50,
    rationale: 'Street/easement routing multiplier over straight-line MST and sewer trunk distance (placeholder assumption).',
  },
  pipeUnitCostMult: {
    min: 0.90,
    mode: 1.05,
    max: 1.30,
    rationale: 'Pipe excavation/trenching unit cost multiplier capturing volcanic rock/coral variability (placeholder assumption).',
  },
  nonPipeCostMult: {
    min: 0.90,
    mode: 1.05,
    max: 1.25,
    rationale: 'Hookup, treatment plant, tie-in, and SMA permitting cost multiplier (placeholder assumption).',
  },
  governanceLandAdderPerHome: {
    min: 0,
    mode: 3500,
    max: 9000,
    rationale: 'Per-home allowance for treatment site land, easements, and RME setup (placeholder assumption).',
  },
  sharedInflationMult: {
    min: 0.90,
    mode: 1.00,
    max: 1.25,
    rationale: 'Correlated Hawaiʻi construction market inflation applied symmetrically to both standalone and cluster capital (placeholder assumption).',
  },
};

/** Present-value factor for an annual O&M stream over `years` at real discount rate `discountRate`. */
export function presentValueAnnuityFactor(
  discountRate: number,
  years: number = LIFECYCLE_HORIZON_YEARS
): number {
  if (discountRate <= 0) return years;
  return (1 - (1 + discountRate) ** -years) / discountRate;
}

/** Present value of discrete mid-lifecycle equipment replacement events within `horizonYears`. */
export function presentValueReplacementSchedule(
  schedule: readonly ReplacementEvent[],
  discountRate: number,
  horizonYears: number = LIFECYCLE_HORIZON_YEARS
): number {
  let pv = 0;
  for (const ev of schedule) {
    if (ev.year > 0 && ev.year <= horizonYears) {
      pv += discountRate <= 0 ? ev.costUsd : ev.costUsd / (1 + discountRate) ** ev.year;
    }
  }
  return pv;
}
