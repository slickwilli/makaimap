/**
 * Single source of truth for MakaiMap conceptual engineering, routing, O&M,
 * lifecycle discounting, and Monte Carlo sensitivity assumptions.
 *
 * IMPORTANT: All cost, O&M, routing, and distribution parameters below are
 * preliminary planning benchmarks / placeholders — NOT engineering-grade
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

// --- Annual Operations & Maintenance (O&M) & Lifecycle NPC Constants ---

/** Conceptual annual O&M for conventional septic (3–5 yr pumping amortized) in $/yr/home (placeholder benchmark). */
export const ANNUAL_OM_CONVENTIONAL_SEPTIC = 175;

/** Conceptual annual O&M for residential ATU (power + DOH-mandated service contract) in $/yr/home (placeholder benchmark). */
export const ANNUAL_OM_ATU = 550;

/** Conceptual annual O&M for a decentralized neighborhood cluster system in $/yr/home (placeholder benchmark). */
export const ANNUAL_OM_CLUSTER_PER_HOME = 360;

/** Fallback statewide average annual municipal sewer utility bill in $/yr/home (see COUNTY_ANNUAL_SEWER_UTILITY_USD for sourced county rates). */
export const ANNUAL_OM_SEWER_UTILITY_PER_HOME = 1150;

/**
 * Sourced FY2026–FY2027 county single-family residential municipal sewer utility schedules ($/yr/home).
 * Note: Municipal sewer bills bundle treatment O&M AND systemwide capital/debt recovery.
 */
export const COUNTY_ANNUAL_SEWER_UTILITY_USD: Record<HawaiiCounty, number> = {
  /** Honolulu ENV schedule effective Jul 1, 2026: $48.27/mo base + $11.83/kgal (after 20% irrigation credit) = $131.08/mo at 9,000 gal/mo benchmark. */
  Honolulu: 1573,
  /** Maui County DEM Wastewater FY2027 (Jul 1, 2026): $61.00/mo base + $4.60/kgal (9,000 gal cap) = $93.20/mo at 7,000 gal/mo typical usage. */
  Maui: 1118,
  /** Kauaʻi County DPW Bill 2874 (11%/yr phase-in, FY2026): ~$91.00/mo typical single-family residential benchmark. */
  Kauai: 1092,
  /** Hawaiʻi County DEM Wastewater Division active 2026 flat single-unit residential rate: $52.00/mo (proposed Bill 183 hikes start 2027). */
  Hawaii: 624,
};

/** Derives Hawaiʻi county from the 1st digit (Division) of a 9-digit TMK (1=Honolulu, 2=Maui, 3=Hawaii, 4=Kauai). */
export function countyFromTmk(tmk: string): HawaiiCounty {
  const d = (tmk || '').replace(/\D/g, '')[0];
  if (d === '2') return 'Maui';
  if (d === '3') return 'Hawaii';
  if (d === '4') return 'Kauai';
  return 'Honolulu';
}

/** Returns sourced FY2026–FY2027 annual residential municipal sewer utility charge for a Hawaiʻi county. */
export function getCountyAnnualSewerUtility(county: HawaiiCounty): number {
  return COUNTY_ANNUAL_SEWER_UTILITY_USD[county] ?? ANNUAL_OM_SEWER_UTILITY_PER_HOME;
}

export interface ReplacementEvent {
  year: number;
  costUsd: number;
}

/** Placeholder 30-yr minor rehab for passive conventional septic (baffle/riser/distribution box at Yr 20; tank/bed lasts 30+ yrs). */
export const REPLACEMENT_SCHEDULE_CONVENTIONAL_SEPTIC: readonly ReplacementEvent[] = [
  { year: 20, costUsd: 1500 },
];

/** Placeholder 30-yr electromechanical replacement schedule for residential ATU (blowers, effluent pump, control panel/alarms; EPA 30-yr present-worth guidance). */
export const REPLACEMENT_SCHEDULE_ATU: readonly ReplacementEvent[] = [
  { year: 10, costUsd: 3500 },
  { year: 20, costUsd: 4500 },
];

/** Placeholder 30-yr per-home mechanical/membrane overhaul + residential STEP pump replacement for STEP decentralized cluster at Yr 15. */
export const REPLACEMENT_SCHEDULE_CLUSTER_STEP_PER_HOME: readonly ReplacementEvent[] = [
  { year: 15, costUsd: 2800 },
];

/** Placeholder 30-yr per-home mechanical/membrane overhaul for gravity decentralized cluster at Yr 15 (no residential pumps). */
export const REPLACEMENT_SCHEDULE_CLUSTER_GRAVITY_PER_HOME: readonly ReplacementEvent[] = [
  { year: 15, costUsd: 1800 },
];

/** County sewer extensions carry $0 direct homeowner equipment replacement (systemwide capital recovery is bundled into monthly sewer bills). */
export const REPLACEMENT_SCHEDULE_SEWER_EXTENSION_PER_HOME: readonly ReplacementEvent[] = [];

/** Standard 30-year wastewater infrastructure lifecycle analysis horizon in years (EPA/CWSRF planning convention). */
export const LIFECYCLE_HORIZON_YEARS = 30;

/** Default real discount rate (3%) for net present cost calculations (OMB Circular A-94 / EPA water infrastructure benchmark). */
export const DEFAULT_REAL_DISCOUNT_RATE = 0.03;

/** Set of real discount rates (0%, 3%, 5%) reported side by side in lifecycle sensitivity outputs. */
export const SENSITIVITY_DISCOUNT_RATES = [0, 0.03, 0.05] as const;

// --- Stress Scenario Institutional & Market Adders ---

/** Moderate stress placeholder for land acquisition, easements, and RME governance setup in $/home (placeholder assumption). */
export const MODERATE_LAND_RME_ADDER_PER_HOME = 5000;

/** Severe stress placeholder for land acquisition, easements, and RME governance setup in $/home (placeholder assumption). */
export const SEVERE_LAND_RME_ADDER_PER_HOME = 8500;

/** Central scenario placeholder for land, easements, and RME governance setup in $/home (placeholder assumption). */
export const CENTRAL_LAND_RME_ADDER_PER_HOME = 3500;

// --- Seeded Monte Carlo Simulation Constants (Placeholder Assumptions) ---

/** Deterministic Mulberry32 PRNG seed for reproducible Monte Carlo sensitivity draws. */
export const MONTE_CARLO_SEED = 20261215;

/** Number of Monte Carlo simulation draws (2,000 draws; fast & reproducible). */
export const MONTE_CARLO_DRAWS = 2000;

export interface TriangularRange {
  min: number;
  mode: number;
  max: number;
  rationale: string;
}

/**
 * Explicit triangular input distributions for seeded Monte Carlo sensitivity analysis.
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
