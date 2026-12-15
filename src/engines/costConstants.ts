/**
 * Single source of truth for MakaiMap conceptual engineering, routing, O&M,
 * lifecycle discounting, and Monte Carlo sensitivity assumptions.
 *
 * IMPORTANT: All cost, O&M, routing, and distribution parameters below are
 * preliminary planning benchmarks / placeholders — NOT engineering-grade
 * construction estimates or regulatory determinations.
 */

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

/** Conceptual annual municipal county sewer utility billing in $/yr/home (derived from Honolulu/county residential sewer rates; placeholder benchmark). */
export const ANNUAL_OM_SEWER_UTILITY_PER_HOME = 1150;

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
