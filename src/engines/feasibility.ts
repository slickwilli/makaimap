import type {
  CesspoolRecord,
  OverallSiteDifficulty,
  ParcelFeasibility,
  RuleCheck,
  StandaloneBaselineKind,
  SystemOptionEvaluation,
} from '../types/cesspool';
import {
  ANNUAL_OM_ATU,
  ANNUAL_OM_CLUSTER_PER_HOME,
  ANNUAL_OM_CONVENTIONAL_SEPTIC,
  countyFromTmk,
  getCountyAnnualSewerUtility,
} from './costConstants';

const METERS_TO_FEET = 3.28084;

function formatFeet(meters: number | null): string {
  if (meters == null) return 'N/A';
  const ft = Math.round(meters * METERS_TO_FEET);
  return `${ft.toLocaleString()} ft (${Math.round(meters)} m)`;
}

/**
 * Evaluates a single Hawaiʻi TMK cesspool parcel against DOH HAR Title 11, Chapter 62
 * & Chapter 23 (UIC) wastewater rules using official Statewide & County GIS attributes.
 */
export function evaluateParcelFeasibility(cp: CesspoolRecord): ParcelFeasibility {
  const checks: RuleCheck[] = [];

  // 1. HAR 11-62-31.1: 10,000 sq ft minimum lot area per IWS
  const lotSqFt = cp.lotAreaSqFt;
  if (lotSqFt == null) {
    checks.push({
      id: 'lot_size',
      label: 'Minimum Lot Area (10,000 sq ft)',
      citation: 'HAR §11-62-31.1',
      status: 'verify',
      measuredValue: 'Unknown',
      detail: 'Parcel area unavailable in GIS join; civil engineer must verify usable disposal area.',
    });
  } else if (lotSqFt < 5500) {
    checks.push({
      id: 'lot_size',
      label: 'Minimum Lot Area (10,000 sq ft)',
      citation: 'HAR §11-62-31.1',
      status: 'gis_blocker',
      measuredValue: `${lotSqFt.toLocaleString()} sq ft`,
      detail: 'Severely undersized legacy lot (<5,500 sq ft). Conventional leach field infeasible; compact ATU variance, sewer tie-in, or shared cluster strongly recommended.',
    });
  } else if (lotSqFt < 10000) {
    checks.push({
      id: 'lot_size',
      label: 'Minimum Lot Area (10,000 sq ft)',
      citation: 'HAR §11-62-31.1',
      status: 'verify',
      measuredValue: `${lotSqFt.toLocaleString()} sq ft`,
      detail: 'Below the 10,000 sq ft standard IWS threshold. Pre-1991 non-conforming lots may qualify for an engineered ATU or compact absorption bed.',
    });
  } else {
    checks.push({
      id: 'lot_size',
      label: 'Minimum Lot Area (10,000 sq ft)',
      citation: 'HAR §11-62-31.1',
      status: 'no_gis_flag',
      measuredValue: `${lotSqFt.toLocaleString()} sq ft`,
      detail: 'Meets standard 10,000 sq ft lot area minimum for an Individual Wastewater System.',
    });
  }

  // 2. Vertical separation to groundwater (HAR 11-62-34)
  const dtw = cp.depthToWaterM;
  if (dtw == null) {
    checks.push({
      id: 'water_table',
      label: 'Depth to Groundwater Table',
      citation: 'HAR §11-62-34',
      status: 'verify',
      measuredValue: 'Unknown',
      detail: 'Groundwater depth not modeled; site test pit required to confirm 3 ft vertical separation below leach bed.',
    });
  } else if (dtw < 1.2) {
    checks.push({
      id: 'water_table',
      label: 'Depth to Groundwater Table',
      citation: 'HAR §11-62-34',
      status: 'gis_blocker',
      measuredValue: `${(dtw * METERS_TO_FEET).toFixed(1)} ft (${dtw.toFixed(1)} m)`,
      detail: 'Very shallow water table (<4 ft). Standard gravity leach trench cannot achieve 3 ft vertical separation; requires raised/mounded ATU or off-site sewer/cluster.',
    });
  } else if (dtw < 2.0) {
    checks.push({
      id: 'water_table',
      label: 'Depth to Groundwater Table',
      citation: 'HAR §11-62-34',
      status: 'verify',
      measuredValue: `${(dtw * METERS_TO_FEET).toFixed(1)} ft (${dtw.toFixed(1)} m)`,
      detail: 'Marginal groundwater depth (4–6.5 ft). Shallow-trench or mounded absorption bed design likely needed.',
    });
  } else {
    checks.push({
      id: 'water_table',
      label: 'Depth to Groundwater Table',
      citation: 'HAR §11-62-34',
      status: 'no_gis_flag',
      measuredValue: `${(dtw * METERS_TO_FEET).toFixed(1)} ft (${dtw.toFixed(1)} m)`,
      detail: 'Adequate vertical separation above modeled water table for subsurface disposal.',
    });
  }

  // 3. DOH Underground Injection Control (UIC) Drinking-Water Aquifer Line
  if (cp.aboveUicLine) {
    checks.push({
      id: 'uic_line',
      label: 'DOH UIC Line (Drinking Water Aquifer)',
      citation: 'HAR §11-23 / §11-62',
      status: 'verify',
      measuredValue: 'Above UIC Line (Mauka)',
      detail: 'Located mauka of the DOH UIC Line over a protected drinking-water aquifer. Seepage pits and injection wells are prohibited; disposal requires shallow absorption beds, ATU, or sewer.',
    });
  } else {
    checks.push({
      id: 'uic_line',
      label: 'DOH UIC Line (Drinking Water Aquifer)',
      citation: 'HAR §11-23 / §11-62',
      status: 'no_gis_flag',
      measuredValue: cp.uicZone || 'Below UIC Line (Makai)',
      detail: 'Located makai (seaward) of the DOH UIC Line. Coastal nutrient/reef protections still govern treatment level.',
    });
  }

  // 4. Soil Suitability & Hydraulic Conductivity (NRCS SSURGO)
  const soilRating = (cp.soilSepticRating || '').toLowerCase();
  const ksat = cp.ksatRep;
  if (soilRating.includes('very limited') || (ksat != null && (ksat < 1.5 || ksat > 140))) {
    checks.push({
      id: 'soil',
      label: 'Soil Percolation & NRCS Septic Rating',
      citation: 'HAR §11-62-34 / NRCS',
      status: 'verify',
      measuredValue: cp.soilSepticRating
        ? `${cp.soilSepticRating}${ksat != null ? ` (${ksat} µm/s)` : ''}`
        : 'Limited',
      detail:
        ksat != null && ksat > 140
          ? 'Excessively fast percolation (coral/basalt). Risk of rapid untreated effluent transport; enhanced treatment (ATU) advised.'
          : 'NRCS rates soils "Very limited" for conventional absorption fields (clay, wetness, or shallow rock). Expect percolation testing & engineered bed.',
    });
  } else if (soilRating.includes('somewhat limited')) {
    checks.push({
      id: 'soil',
      label: 'Soil Percolation & NRCS Septic Rating',
      citation: 'HAR §11-62-34 / NRCS',
      status: 'verify',
      measuredValue: `${cp.soilSepticRating}${ksat != null ? ` (${ksat} µm/s)` : ''}`,
      detail: 'Moderately constrained soils; larger leach field footprint or engineered media may be needed.',
    });
  } else {
    checks.push({
      id: 'soil',
      label: 'Soil Percolation & NRCS Septic Rating',
      citation: 'HAR §11-62-34 / NRCS',
      status: 'no_gis_flag',
      measuredValue: cp.soilSepticRating || (ksat != null ? `${ksat} µm/s` : 'Favorable'),
      detail: 'NRCS soils are favorable for standard subsurface absorption.',
    });
  }

  // 5. Shoreline, Stream & Wetland Setbacks (HAR 11-62: 100 ft from surface water/coast)
  const nearestWaterM = Math.min(
    cp.distCoastM ?? Infinity,
    cp.distStreamM ?? Infinity,
    cp.distWetlandM ?? Infinity
  );
  const nearestWaterType =
    nearestWaterM === cp.distCoastM
      ? 'coastline'
      : nearestWaterM === cp.distStreamM
        ? 'stream'
        : 'wetland';
  if (nearestWaterM < 30.5) {
    checks.push({
      id: 'water_setback',
      label: 'Coastline / Stream / Wetland Setback',
      citation: 'HAR §11-62-31.2 (100 ft)',
      status: 'gis_blocker',
      measuredValue: `${formatFeet(nearestWaterM)} to ${nearestWaterType}`,
      detail: `Within 100 ft of a ${nearestWaterType}. Standard disposal placement faces strict DOH setback and nutrient-loading restrictions.`,
    });
  } else if (nearestWaterM < 100) {
    checks.push({
      id: 'water_setback',
      label: 'Coastline / Stream / Wetland Setback',
      citation: 'HAR §11-62-31.2 (100 ft)',
      status: 'verify',
      measuredValue: `${formatFeet(nearestWaterM)} to ${nearestWaterType}`,
      detail: `Close proximity to ${nearestWaterType}. Careful siting required to maintain setback from edge of absorption field.`,
    });
  } else {
    checks.push({
      id: 'water_setback',
      label: 'Coastline / Stream / Wetland Setback',
      citation: 'HAR §11-62-31.2 (100 ft)',
      status: 'no_gis_flag',
      measuredValue: `${formatFeet(nearestWaterM)} to ${nearestWaterType}`,
      detail: 'Exceeds 100 ft horizontal setback from mapped streams, wetlands, and shoreline.',
    });
  }

  // 6. FEMA Flood Zone (DFIRM), Sea-Level Rise & Coastal SMA
  if (cp.inSlr2030 || cp.inSlr2050) {
    checks.push({
      id: 'slr_flood_sma',
      label: 'FEMA Flood, Sea-Level Rise & Coastal SMA',
      citation: 'FEMA DFIRM / HRS Ch. 205A',
      status: 'gis_blocker',
      measuredValue: `${cp.inSlr2030 ? '2030 SLR' : '2050 SLR'} · Zone ${cp.floodZone || 'N/A'}${cp.inSma ? ' · SMA' : ''}`,
      detail: 'Parcel faces pre-2050 sea-level rise exposure. Investing in a buried onsite leach field risks tidal failure; sewer tie-in or upland cluster is strongly preferred.',
    });
  } else if (cp.inSfha || cp.inSma) {
    checks.push({
      id: 'slr_flood_sma',
      label: 'FEMA Flood, Sea-Level Rise & Coastal SMA',
      citation: 'FEMA DFIRM / HRS Ch. 205A',
      status: 'verify',
      measuredValue: `FEMA Zone ${cp.floodZone || 'X'}${cp.inSfha ? ' (SFHA)' : ''}${cp.inSma ? ' · SMA' : ''}`,
      detail: cp.inSfha
        ? `Inside FEMA Special Flood Hazard Area (Zone ${cp.floodZone}). Tanks require buoyancy anchoring and elevated/watertight ATU controls${cp.inSma ? ', plus county SMA review' : ''}.`
        : 'Inside the Coastal Special Management Area (SMA). Conversion requires county SMA exemption or minor permit review (~2–4 months).',
    });
  } else {
    checks.push({
      id: 'slr_flood_sma',
      label: 'FEMA Flood, Sea-Level Rise & Coastal SMA',
      citation: 'FEMA DFIRM / HRS Ch. 205A',
      status: 'no_gis_flag',
      measuredValue: `FEMA Zone ${cp.floodZone || 'X'} · Outside SMA`,
      detail: 'Outside mapped 100-year FEMA flood hazard zones, SMA, and 2050 sea-level rise.',
    });
  }

  // 7. Existing Municipal Sewer Main / Wastewater Infrastructure Proximity
  const sewerM = cp.nearestSewerMainM;
  const sewerDia = cp.nearestSewerDiameterIn ? `${cp.nearestSewerDiameterIn}″ ` : '';
  if (sewerM != null && sewerM <= 65) {
    checks.push({
      id: 'sewer_main',
      label: 'Existing Municipal Sewer Main',
      citation: 'County Utilities GIS',
      status: 'no_gis_flag',
      measuredValue: `${formatFeet(sewerM)} (${sewerDia}main)`,
      detail: `Active municipal ${sewerDia}sewer main sits ${formatFeet(sewerM)} away (within direct lateral range). Verify stub availability with County Wastewater Services—tie-in may be faster and cleaner than an onsite ATU.`,
    });
  } else if (sewerM != null && sewerM <= 250) {
    checks.push({
      id: 'sewer_main',
      label: 'Existing Municipal Sewer Main',
      citation: 'County Utilities GIS',
      status: 'verify',
      measuredValue: `${formatFeet(sewerM)} (${sewerDia}main)`,
      detail: `Located ${formatFeet(sewerM)} from an existing ${sewerDia}municipal sewer main. Economical via a multi-home street extension or shared neighbor lateral.`,
    });
  } else if (sewerM != null) {
    checks.push({
      id: 'sewer_main',
      label: 'Existing Municipal Sewer Main',
      citation: 'County Utilities GIS',
      status: 'verify',
      measuredValue: `${(sewerM / 1000).toFixed(2)} km away`,
      detail: 'Outside immediate municipal sewer service corridor; onsite IWS or decentralized neighborhood cluster is the practical path.',
    });
  } else {
    checks.push({
      id: 'sewer_main',
      label: 'Nearest Wastewater Treatment Facility',
      citation: 'DOH WWTP GIS',
      status: cp.nearestWwtpM != null && cp.nearestWwtpM <= 1500 ? 'verify' : 'verify',
      measuredValue:
        cp.nearestWwtpM != null ? `${(cp.nearestWwtpM / 1000).toFixed(2)} km to WWTP` : 'Unsewered area',
      detail:
        cp.nearestWwtpName != null
          ? `Nearest mapped facility: ${cp.nearestWwtpName}. Street-level sewer main GIS is mapped on Oʻahu, Maui, and Hawaiʻi Island (not yet published as polylines on Kauaʻi); verify local sewer availability with your county wastewater division.`
          : 'No mapped municipal sewer main on this island layer yet; confirm county sewer availability locally.',
    });
  }

  // Site difficulty & 2026 Hawaiʻi cost multipliers
  const slope = cp.slopeDeg ?? 0;
  const failCount = checks.filter((c) => c.status === 'gis_blocker').length;
  const warnCount = checks.filter((c) => c.status === 'verify').length;
  const overallDifficulty: OverallSiteDifficulty =
    failCount >= 2 || cp.inSlr2030 || (lotSqFt != null && lotSqFt < 5500)
      ? 'severe'
      : failCount === 1 || warnCount >= 4
        ? 'constrained'
        : 'standard';

  const smaCostAdder = cp.inSma ? 3000 : 0;
  const sfhaCostAdder = cp.inSfha ? 3500 : 0;
  const slopeCostAdder = slope > 14 ? 4500 : slope > 9 ? 2000 : 0;
  const soilCostAdder = soilRating.includes('very limited') ? 3500 : 0;

  // Option 1: Conventional Septic Tank + Leach Field
  const convBlockers: string[] = [];
  const convNotes: string[] = [];
  if (lotSqFt != null && lotSqFt < 7500) convBlockers.push(`Lot size (${lotSqFt.toLocaleString()} sq ft) too tight for standard leach field + reserve area.`);
  if (dtw != null && dtw < 1.4) convBlockers.push(`Shallow water table (${(dtw * METERS_TO_FEET).toFixed(1)} ft) blocks gravity trench separation.`);
  if (cp.inSlr2030 || cp.inSlr2050) convBlockers.push('2030/2050 sea-level rise exposure threatens subsurface leach field.');
  if (nearestWaterM < 30.5) convBlockers.push(`Within 100 ft HAR 11-62 setback of ${nearestWaterType}.`);

  if (cp.aboveUicLine) convNotes.push('Above DOH UIC Line: seepage pits prohibited (must use shallow absorption trench/bed).');
  if (cp.inSfha) convNotes.push(`FEMA Flood Zone ${cp.floodZone}: tank buoyancy anchoring required (+~$3.5k).`);
  if (lotSqFt != null && lotSqFt >= 7500 && lotSqFt < 10000) convNotes.push('Requires pre-1991 legacy lot exception under HAR 11-62-31.1.');
  if (soilRating.includes('very limited')) convNotes.push('NRCS "Very limited" soils likely increase leach field bed sizing.');

  const convVerdict =
    convBlockers.length > 0
      ? 'infeasible'
      : convNotes.length >= 2 || (dtw != null && dtw < 2.0)
        ? 'conditional'
        : 'feasible';
  const convLow = 25000 + smaCostAdder + sfhaCostAdder + slopeCostAdder + Math.round(soilCostAdder * 0.6);
  const convHigh = 36000 + smaCostAdder + sfhaCostAdder + slopeCostAdder + soilCostAdder;

  const conventionalOption: SystemOptionEvaluation = {
    type: 'conventional_septic',
    name: 'Conventional Septic Tank & Leach Field',
    shortName: 'Conventional Septic',
    verdict: convVerdict,
    costLow: convLow,
    costHigh: convHigh,
    costMid: Math.round((convLow + convHigh) / 2),
    annualOmCost: ANNUAL_OM_CONVENTIONAL_SEPTIC,
    nitrogenRemovalPct: 35,
    timelineMonths: cp.inSma ? '8–14 mo' : '6–10 mo',
    summary:
      convVerdict === 'feasible'
        ? 'Lowest-cost standalone conversion where lot area, soils, and water table support a standard absorption bed.'
        : convVerdict === 'conditional'
          ? 'Potentially viable pending site percolation test and licensed civil engineer review.'
          : 'Site constraints prevent a standard gravity leach field under HAR 11-62.',
    blockers: convBlockers,
    notes: convNotes,
  };

  // Option 2: Aerobic Treatment Unit (ATU) + Engineered Dispersal
  const atuBlockers: string[] = [];
  const atuNotes: string[] = [];
  if (lotSqFt != null && lotSqFt < 4000) atuBlockers.push('Lot under 4,000 sq ft leaves minimal room even for compact ATU + drip dispersal.');
  if (cp.inSlr2030) atuBlockers.push('Exposed to 2030 sea-level rise inundation; permanent onsite disposal is high-risk.');
  if (dtw != null && dtw < 1.2) atuNotes.push('Requires raised/mounded engineered dispersal bed (+~$6k).');
  if (cp.inSfha) atuNotes.push(`FEMA Flood Zone ${cp.floodZone}: elevate ATU blower/panel above Base Flood Elevation.`);
  if (cp.aboveUicLine) atuNotes.push('Strong groundwater protection above DOH UIC drinking-water aquifer line.');
  atuNotes.push('Requires electricity & annual DOH-mandated O&M service contract (~$550/yr).');

  const moundAdder = dtw != null && dtw < 1.4 ? 6000 : 0;
  const atuLow = 38000 + smaCostAdder + sfhaCostAdder + slopeCostAdder + moundAdder;
  const atuHigh = 52000 + smaCostAdder + sfhaCostAdder + slopeCostAdder + moundAdder + soilCostAdder;
  const atuVerdict =
    atuBlockers.length > 0 ? 'infeasible' : moundAdder > 0 || nearestWaterM < 30.5 ? 'conditional' : 'feasible';

  const atuOption: SystemOptionEvaluation = {
    type: 'atu',
    name: 'Aerobic Treatment Unit (ATU) + Engineered Bed',
    shortName: 'Aerobic Unit (ATU)',
    verdict: atuVerdict,
    costLow: atuLow,
    costHigh: atuHigh,
    costMid: Math.round((atuLow + atuHigh) / 2),
    annualOmCost: ANNUAL_OM_ATU,
    nitrogenRemovalPct: 68,
    timelineMonths: cp.inSma ? '10–16 mo' : '7–12 mo',
    summary:
      atuVerdict === 'infeasible'
        ? 'Extreme coastal/lot-size limits make even an engineered ATU risky without an off-site cluster or sewer tie-in.'
        : 'Higher-treatment individual system suited for tighter Hawaiʻi lots, UIC aquifer zones, and reef protection.',
    blockers: atuBlockers,
    notes: atuNotes,
  };

  // Option 3: Neighborhood Cluster Wastewater System (Shared STEP / MBR)
  const clusterLow = 19000 + Math.round(smaCostAdder * 0.4);
  const clusterHigh = 29000 + Math.round(smaCostAdder * 0.5);
  const clusterOption: SystemOptionEvaluation = {
    type: 'cluster_system',
    name: 'Neighborhood Cluster Wastewater System',
    shortName: 'Shared Cluster',
    verdict: 'feasible',
    costLow: clusterLow,
    costHigh: clusterHigh,
    costMid: Math.round((clusterLow + clusterHigh) / 2),
    annualOmCost: ANNUAL_OM_CLUSTER_PER_HOME,
    nitrogenRemovalPct: 82,
    timelineMonths: '14–24 mo (group)',
    summary:
      'Shared collection line + upland/engineered small treatment unit serving 6–60 neighbors—unlocks tight coastal & flood-zone lots while cutting per-home cost.',
    blockers: [],
    notes: [
      'Requires neighbor coordination, HOA/nonprofit/county sponsorship, and shared easement.',
      'Eligible for DOH Clean Water State Revolving Fund (CWSRF) infrastructure financing.',
    ],
  };

  // Option 4: Direct / Extended Municipal Sewer Connection (using real County Sewer Main distance!)
  const sewerDirect = sewerM != null && sewerM <= 65;
  const sewerNear = sewerM != null && sewerM <= 300;
  const sewerLow = sewerDirect ? 18000 : sewerNear ? 24000 : 32000;
  const sewerHigh = sewerDirect ? 29000 : sewerNear ? 38000 : 65000;

  const sewerOption: SystemOptionEvaluation = {
    type: 'sewer_extension',
    name: sewerDirect ? 'Direct County Sewer Lateral Tie-In' : 'County Sewer Main Extension',
    shortName: sewerDirect ? 'Direct Sewer Tie-In' : 'County Sewer Ext.',
    verdict: sewerDirect ? 'feasible' : sewerNear ? 'conditional' : 'infeasible',
    costLow: sewerLow,
    costHigh: sewerHigh,
    costMid: Math.round((sewerLow + sewerHigh) / 2),
    annualOmCost: getCountyAnnualSewerUtility(countyFromTmk(cp.tmk)),
    nitrogenRemovalPct: 90,
    timelineMonths: sewerDirect ? '4–9 mo' : '18–36 mo (group/CIP)',
    summary: sewerDirect
      ? `Active ${sewerDia}county sewer main is just ${formatFeet(sewerM)} away—direct lateral tie-in is a top candidate if stub capacity is available.`
      : sewerNear
        ? `Existing ${sewerDia}county sewer main is ${formatFeet(sewerM)} away—strong candidate for a shared neighbor lateral extension.`
        : `Nearest mapped county sewer main is ${sewerM != null ? `${(sewerM / 1000).toFixed(2)} km` : '>1 km'} away; standalone connection is uneconomical without county CIP.`,
    blockers: sewerNear ? [] : ['No mapped county sewer main within 300 m (~1,000 ft) service radius.'],
    notes: [
      'Verify lateral stub, hydraulic capacity, and sewer facility fees with your County Wastewater / Environmental Services division.',
      'Eliminates onsite disposal entirely—ideal for SLR, FEMA flood, and UIC aquifer zones.',
    ],
  };

  // Pick best standalone baseline option (Direct Sewer if right next to main & cheaper/better, else Conventional, else ATU).
  // Explicitly flag `noFeasibleStandalone` when ALL standalone options (direct sewer, conventional septic, ATU)
  // are flagged infeasible under GIS screening so hypothetical ATU replacement costs are never conflated
  // with feasible standalone alternatives.
  let recommendedIndividual: SystemOptionEvaluation;
  let noFeasibleStandalone = false;
  let standaloneBaselineKind: StandaloneBaselineKind;

  if (
    sewerOption.verdict === 'feasible' &&
    (conventionalOption.verdict !== 'feasible' || sewerOption.costMid <= conventionalOption.costMid)
  ) {
    recommendedIndividual = sewerOption;
    standaloneBaselineKind = 'feasible';
  } else if (conventionalOption.verdict === 'feasible') {
    recommendedIndividual = conventionalOption;
    standaloneBaselineKind = 'feasible';
  } else if (atuOption.verdict !== 'infeasible') {
    recommendedIndividual = atuOption;
    standaloneBaselineKind = atuOption.verdict;
  } else if (conventionalOption.verdict === 'conditional') {
    recommendedIndividual = conventionalOption;
    standaloneBaselineKind = 'conditional';
  } else {
    noFeasibleStandalone = true;
    standaloneBaselineKind = 'no_feasible_standalone';
    recommendedIndividual = {
      ...atuOption,
      summary:
        'No feasible standalone onsite system under GIS screening (lot <4,000 sq ft or 2030 SLR exposure); shared cluster or municipal sewer is required. Cost shown is a hypothetical ATU replacement proxy only.',
    };
  }

  // Reef & drinking-water urgency score (0–100)
  let urgency = cp.priorityLevel === 1 ? 64 : cp.priorityLevel === 2 ? 42 : 22;
  if (cp.distCoastM != null && cp.distCoastM < 150) urgency += 14;
  else if (cp.distCoastM != null && cp.distCoastM < 500) urgency += 7;
  if (cp.distStreamM != null && cp.distStreamM < 100) urgency += 8;
  if (cp.inSlr2030 || cp.inSlr2050) urgency += 10;
  if (cp.inSfha) urgency += 5;
  if (cp.aboveUicLine) urgency += 5;
  if (cp.coralRank != null && cp.coralRank >= 2) urgency += 5;
  if (cp.inWellCaptureZone) urgency += 6;
  if (cp.nearSwimBeach) urgency += 4;

  return {
    cesspoolId: cp.id,
    overallDifficulty,
    conventionalAllowed: conventionalOption.verdict !== 'infeasible',
    requiresEngineeredOrOffsite: conventionalOption.verdict === 'infeasible',
    noFeasibleStandalone,
    standaloneBaselineKind,
    checks,
    options: [sewerOption, conventionalOption, atuOption, clusterOption],
    recommendedIndividual,
    reefUrgencyScore: Math.min(100, Math.round(urgency)),
    annualNitrogenKg: Math.round((cp.nitrogenKgDay || 0.14) * 365 * 10) / 10,
    annualEffluentGal: Math.round((cp.effluentGpd || 600) * 365),
  };
}
