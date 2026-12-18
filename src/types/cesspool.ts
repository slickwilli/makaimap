export type PriorityLevel = 1 | 2 | 3;

export type HawaiiCounty = 'Honolulu' | 'Kauai' | 'Maui' | 'Hawaii';

export interface RegionManifestEntry {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  county: 'Honolulu' | 'Kauai' | 'Maui' | 'Hawaii' | string;
  island: string;
  bbox: [number, number, number, number];
  center: [number, number];
  zoom: number;
  hasSewerMains: boolean;
  totalCesspools: number;
  priority1Count: number;
}

export interface CesspoolRecord {
  id: string;
  tmk: string;
  tmkFormatted: string;
  streetAddress?: string | null;
  fullAddress?: string | null;
  lon: number;
  lat: number;
  town: string;
  ahupuaa: string;
  moku: string;
  blockId: string | null;
  priorityLevel: PriorityLevel;
  priorityScore: number | null;
  prioritySource: string;
  in2017CpZone: boolean;
  lotAreaSqFt: number | null;
  qpubLink: string | null;
  zoningCode: string | null;
  zoningDesc: string | null;
  inSma: boolean;
  uicZone: string | null;
  aboveUicLine: boolean;
  floodZone: string | null;
  inSfha: boolean;
  distCoastM: number | null;
  distStreamM: number | null;
  distWetlandM: number | null;
  distMunWellM: number | null;
  distDomWellM: number | null;
  depthToWaterM: number | null;
  elevationM: number | null;
  slopeDeg: number | null;
  rainfallIn: number | null;
  depthToBedrockCm: number | null;
  soilSepticRating: string | null;
  ksatRep: number | null;
  floodFreq: string | null;
  osdsDensityPerAcre: number | null;
  inSlr2030: boolean;
  inSlr2050: boolean;
  inSlr2100: boolean;
  inWellCaptureZone: boolean;
  coralRank: number | null;
  reefFishRank: number | null;
  nearSwimBeach: boolean;
  effluentGpd: number;
  nitrogenKgDay: number;
  phosphorusKgDay: number;
  effluentSource: string;
  nitrogenSource?: string;
  /** Number of HCPT cesspool point records sharing this 9-digit TMK (parcel-level OSDS load is prorated by 1/k). */
  parcelCesspoolCount?: number;
  osdsJoinMethod?: 'exact_tmk9' | 'oahu_tmk8_exact' | 'unmatched';
  nearestSewerMainM: number | null;
  nearestSewerLon?: number | null;
  nearestSewerLat?: number | null;
  nearestSewerDiameterIn: number | null;
  nearestSewerOwner: string | null;
  nearestWwtpM: number | null;
  nearestWwtpName: string | null;
}

export interface WwtpFacility {
  id: number;
  name: string;
  county: string;
  ownerType: string;
  type: string;
  lon: number;
  lat: number;
}

export interface RegionDataset {
  meta: {
    regionId: string;
    regionName: string;
    shortName?: string;
    subtitle: string;
    county: string;
    island: string;
    bbox: [number, number, number, number];
    center: [number, number];
    zoom: number;
    fetchedAt: string;
    hasSewerMains?: boolean;
    source: string;
    totalCesspools: number;
    uniqueParcelCount?: number;
    multiCesspoolParcelCount?: number;
    priorityCounts: Record<string, number>;
    townCounts: Record<string, number>;
    ahupuaaCounts: Record<string, number>;
    lotAreaMatched: number;
    osdsMatchedCount?: number;
    osdsNitrogenMatchedCount?: number;
    osdsExactMatchCount?: number;
    osdsUnmatchedCount?: number;
    addressMatchedCount?: number;
    sewerMainCount: number;
    sewerWithin150mCount: number;
    uicAboveCount: number;
    sfhaCount: number;
    totalEffluentGpd: number;
    totalNitrogenKgYr: number;
  };
  wwtps: WwtpFacility[];
  cesspools: CesspoolRecord[];
}

export type RuleStatus = 'no_gis_flag' | 'verify' | 'gis_blocker';

export interface RuleCheck {
  id: string;
  label: string;
  citation: string;
  status: RuleStatus;
  measuredValue: string;
  detail: string;
}

export type SystemType = 'conventional_septic' | 'atu' | 'cluster_system' | 'sewer_extension';

export type SystemVerdict = 'feasible' | 'conditional' | 'infeasible';

export interface SystemOptionEvaluation {
  type: SystemType;
  name: string;
  shortName: string;
  verdict: SystemVerdict;
  costLow: number;
  costHigh: number;
  costMid: number;
  annualOmCost: number;
  nitrogenRemovalPct: number;
  timelineMonths: string;
  summary: string;
  blockers: string[];
  notes: string[];
}

export type OverallSiteDifficulty = 'standard' | 'constrained' | 'severe';

export type StandaloneBaselineKind =
  | 'feasible'
  | 'conditional'
  | 'no_feasible_standalone';

export interface ParcelFeasibility {
  cesspoolId: string;
  overallDifficulty: OverallSiteDifficulty;
  conventionalAllowed: boolean;
  requiresEngineeredOrOffsite: boolean;
  /** True when all standalone options (direct sewer, conventional septic, ATU) are flagged infeasible under GIS screening. */
  noFeasibleStandalone: boolean;
  /** Distinguishes feasible/conditional standalone options from hypothetical infeasible-ATU proxies (infrastructure enablement). */
  standaloneBaselineKind: StandaloneBaselineKind;
  checks: RuleCheck[];
  options: SystemOptionEvaluation[];
  recommendedIndividual: SystemOptionEvaluation;
  reefUrgencyScore: number; // 0-100
  annualNitrogenKg: number;
  annualEffluentGal: number;
}

export interface HouseholdProfile {
  householdSize: number;
  annualIncome: number;
  isPrimaryResidence: boolean;
  isSenior62Plus: boolean;
  isRuralEligible: boolean;
}

export interface AidProgramMatch {
  id: string;
  name: string;
  agency: string;
  kind: 'loan' | 'grant' | 'subsidy' | 'community';
  eligible: boolean;
  eligibilityReason: string;
  estimatedGrantOrSubsidy: number;
  estimatedLoanCoverage: number;
  aprPct: number | null;
  termYears: number | null;
  actionNote: string;
}

export interface FinancialAidSummary {
  countyLabel: string;
  amiLimit100: number;
  amiPct: number;
  baselineSystemCost: number;
  totalEstimatedGrants: number;
  netCostAfterGrants: number;
  estimatedMonthlyPayment: number;
  bestLoanAprPct: number;
  programs: AidProgramMatch[];
  expiredTaxCreditNotice: string;
}

export interface OptimizerConfig {
  maxSpacingMeters: number;
  minClusterSize: number;
  maxClusterSize: number;
  priorityFilter: 'all' | 'p1' | 'p1_p2';
  townFilter: string; // 'ALL' or specific Ahupuaʻa name
  targetBudgetMillions: number;
}

export type ClusterStrategy = 'decentralized_cluster' | 'sewer_extension';
export type CollectionTech = 'gravity_sewer' | 'low_pressure_step';

export type ClusterRobustnessTier =
  | 'saves_severe_stress'
  | 'saves_moderate_stress'
  | 'saves_base_only'
  | 'does_not_save_base';

export interface ClusterCostBreakdown {
  collectionPipeCost: number;
  hookupsCost: number;
  trunkExtensionCost: number;
  treatmentOrTieInFixedCost: number;
  smaAllowanceCost: number;
  engineeringMultiplier: number;
}

export interface ClusterZone {
  id: string;
  rank: number;
  name: string;
  town: string;
  ahupuaa: string;
  strategy: ClusterStrategy;
  collectionTech: CollectionTech;
  parcelIds: string[];
  parcelCount: number;
  /** Distinct 9-digit TMK parcels inside this cluster (may be lower than parcelCount when parcels have multiple cesspools). */
  uniqueParcelCount: number;
  /** Count of cesspool records in this cluster with no feasible standalone onsite option (infrastructure enablement). */
  noFeasibleStandaloneCount: number;
  /** Count of cesspool records in this cluster with a feasible or conditional standalone option. */
  feasibleStandaloneCount: number;
  /** Sum of midpoint standalone costs for feasible/conditional standalone records only (excludes hypothetical infeasible-ATU proxies). */
  feasibleStandaloneIndividualCost: number;
  /** Sum of hypothetical ATU proxy midpoint costs for no_feasible_standalone records. */
  hypotheticalInfeasibleAtuCost: number;
  priority1Count: number;
  priority2Count: number;
  priority3Count: number;
  tightLotsUnlocked: number;
  slrExposedCount: number;
  smaParcelCount: number;
  uicAboveCount: number;
  sfhaCount: number;
  centroid: [number, number];
  hull: [number, number][]; // closed GeoJSON ring [lon, lat][]
  mstEdges: [[number, number], [number, number]][];
  mstPipeLengthM: number;
  /** Longest Euclidean edge in the cluster MST (meters); guaranteed <= maxSpacingMeters. */
  maxMstEdgeM: number;
  avgDistCoastM: number;
  minNearestSewerMainM: number | null;
  nearestSewerDiameterIn: number | null;
  minNearestWwtpM: number | null;
  nearestWwtpName: string | null;
  elevationRangeM: number;
  individualTotalCost: number;
  clusterTotalCost: number;
  costBreakdown: ClusterCostBreakdown;
  costPerParcelCluster: number;
  costPerParcelIndividual: number;
  totalSavings: number;
  savingsPerParcel: number;
  savingsPct: number;
  lifecycleSavings3PctUsd: number;
  robustnessTier: ClusterRobustnessTier;
  savingScenarioIds: string[];
  totalEffluentGpd: number;
  annualNitrogenKgDiverted: number;
  costPerKgNitrogen10Yr: number;
  roiScore: number; // 0-100
  rationale: string[];
}

export interface OptimizationSummary {
  config: OptimizerConfig;
  consideredParcels: number;
  clusteredParcels: number;
  individualOnlyParcels: number;
  clusterCount: number;
  clusters: ClusterZone[];
  parcelToClusterId: Map<string, string>;
  totalIndividualCostAllClusters: number;
  totalClusterCostAllClusters: number;
  totalSavingsAllClusters: number;
  totalAnnualNitrogenDivertedKg: number;
  fundedClustersUnderBudget: number;
  fundedParcelsUnderBudget: number;
  fundedNitrogenDivertedKg: number;
}
