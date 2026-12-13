import type {
  AidProgramMatch,
  CesspoolRecord,
  FinancialAidSummary,
  HouseholdProfile,
} from '../types/cesspool';

/**
 * Estimated 2026 HHFDC / HUD 100% Area Median Income (AMI) by County & Household Size.
 * Homeowners should confirm exact current income tables with HGIA / HHFDC at application.
 */
const COUNTY_AMI_100: Record<string, Record<number, number>> = {
  Honolulu: {
    1: 100400,
    2: 114700,
    3: 129100,
    4: 143400,
    5: 154900,
    6: 166400,
  },
  Kauai: {
    1: 88200,
    2: 100800,
    3: 113400,
    4: 126000,
    5: 136100,
    6: 146200,
  },
  Maui: {
    1: 89600,
    2: 102400,
    3: 115200,
    4: 128000,
    5: 138300,
    6: 148500,
  },
  Hawaii: {
    1: 75200,
    2: 85900,
    3: 96700,
    4: 107400,
    5: 116000,
    6: 124600,
  },
};

const COUNTY_DISPLAY: Record<string, string> = {
  Honolulu: 'Honolulu County',
  Kauai: 'Kauaʻi County',
  Maui: 'Maui County',
  Hawaii: 'Hawaiʻi County',
};

export function getCountyAmi100(county: string, householdSize: number): number {
  const table = COUNTY_AMI_100[county] ?? COUNTY_AMI_100.Honolulu;
  const clamped = Math.max(1, Math.min(6, Math.round(householdSize)));
  return table[clamped] ?? 128000;
}

export function getHonoluluAmi100(householdSize: number): number {
  return getCountyAmi100('Honolulu', householdSize);
}

function calcMonthlyPayment(principal: number, aprPct: number, years: number): number {
  if (principal <= 0) return 0;
  const n = years * 12;
  if (aprPct <= 0) return Math.round(principal / n);
  const r = aprPct / 100 / 12;
  const payment = (principal * r * (1 + r) ** n) / ((1 + r) ** n - 1);
  return Math.round(payment);
}

export function evaluateFinancialAid(
  cp: CesspoolRecord,
  profile: HouseholdProfile,
  systemCost: number,
  isInCluster: boolean,
  county = 'Honolulu'
): FinancialAidSummary {
  const ami100 = getCountyAmi100(county, profile.householdSize);
  const countyLabel = COUNTY_DISPLAY[county] ?? `${county} County`;
  const amiPct = Math.round((profile.annualIncome / ami100) * 100);
  const isP1OrP2 = cp.priorityLevel === 1 || cp.priorityLevel === 2;

  // Most neighbor-island communities and rural Windward Oʻahu qualify for USDA rural tracts
  const isRuralArea =
    county !== 'Honolulu' ||
    profile.isRuralEligible ||
    cp.town === 'Kahaluʻu' ||
    cp.town === 'Waimānalo' ||
    cp.town === 'Waiāhole';

  const programs: AidProgramMatch[] = [];

  // 1. HGIA Cesspool Conversion Loan Program (CCLP — Act 204, 2026)
  const cclpEligible = profile.isPrimaryResidence && isP1OrP2 && amiPct <= 140;
  let cclpSubsidy = 0;
  let cclpApr = 2.0;
  if (cclpEligible) {
    if (amiPct <= 80 && cp.priorityLevel === 1) {
      cclpSubsidy = Math.min(15000, Math.round(systemCost * 0.35));
      cclpApr = 1.0;
    } else if (amiPct <= 100) {
      cclpSubsidy = Math.min(10000, Math.round(systemCost * 0.22));
      cclpApr = 1.5;
    } else {
      cclpSubsidy = Math.min(5000, Math.round(systemCost * 0.12));
      cclpApr = 2.5;
    }
  }

  programs.push({
    id: 'hgias_cclp',
    name: 'HGIA Cesspool Conversion Loan Program (CCLP)',
    agency: 'Hawaiʻi Green Infrastructure Authority (Act 204 · 2026)',
    kind: 'loan',
    eligible: cclpEligible,
    eligibilityReason: cclpEligible
      ? `Matches Phase 1 criteria: Primary residence, Priority ${cp.priorityLevel}, household at ${amiPct}% of ${countyLabel} AMI (≤140% limit).`
      : !profile.isPrimaryResidence
        ? 'Phase 1 prioritizes owner-occupied primary residences.'
        : !isP1OrP2
          ? 'Phase 1 targets Priority 1 and Priority 2 cesspools first (this parcel is Priority 3).'
          : `Household income (${amiPct}% AMI) exceeds the 140% HHFDC ${countyLabel} AMI threshold (~$${Math.round(ami100 * 1.4).toLocaleString()}).`,
    estimatedGrantOrSubsidy: cclpSubsidy,
    estimatedLoanCoverage: cclpEligible ? Math.max(0, systemCost - cclpSubsidy) : 0,
    aprPct: cclpEligible ? cclpApr : null,
    termYears: cclpEligible ? 20 : null,
    actionNote: 'Apply via HGIA CCLP portal with TMK Priority Level and licensed civil engineer quote.',
  });

  // 2. Kauaʻi County Residential Cesspool Conversion Grant (Ordinance 1104 / CWSRF)
  let kauaiCountyGrant = 0;
  if (county === 'Kauai') {
    const kauaiEligible = profile.isPrimaryResidence && isP1OrP2;
    kauaiCountyGrant = kauaiEligible ? Math.min(20000, Math.round(systemCost * 0.5)) : 0;
    programs.push({
      id: 'kauai_grant',
      name: 'Kauaʻi County Residential Cesspool Conversion Grant',
      agency: 'County of Kauaʻi (Ordinance 1104 · CWSRF)',
      kind: 'grant',
      eligible: kauaiEligible,
      eligibilityReason: kauaiEligible
        ? 'Kauaʻi Priority 1/2 owner-occupied residential parcels are eligible for targeted reimbursement grants up to $20,000 during open application cycles.'
        : 'Targeted at Priority 1–2 residential upgrades (or lots adding ADU/rental units) during active Kauaʻi County grant windows.',
      estimatedGrantOrSubsidy: kauaiCountyGrant,
      estimatedLoanCoverage: 0,
      aprPct: null,
      termYears: null,
      actionNote: 'Check Kauaʻi County Housing Agency / Public Works for active reimbursement windows.',
    });
  }

  // 3. EPA / State Engineering Design Assistance
  const epaDesignEligible = isP1OrP2 && amiPct <= 140;
  const epaDesignGrant = epaDesignEligible ? 5400 : 0;
  programs.push({
    id: 'epa_design',
    name: 'EPA-Backed Engineering Design Assistance',
    agency: 'EPA / Hawaiʻi DOH Partner Initiatives',
    kind: 'subsidy',
    eligible: epaDesignEligible,
    eligibilityReason: epaDesignEligible
      ? 'Priority 1/2 residential conversion qualifies for up to 90% coverage of site evaluation & civil engineering design (~$5,400).'
      : 'Prioritized for Priority 1–2 households within moderate-income thresholds.',
    estimatedGrantOrSubsidy: epaDesignGrant,
    estimatedLoanCoverage: 0,
    aprPct: null,
    termYears: null,
    actionNote: 'Helps overcome the $4k–$7k upfront civil engineer hurdle before DOH permit submission.',
  });

  // 4. USDA Section 504 Home Repair Loans & Senior Grants
  const usdaEligible = profile.isPrimaryResidence && isRuralArea && amiPct <= 50;
  const usdaGrant = usdaEligible && profile.isSenior62Plus ? 10000 : 0;
  programs.push({
    id: 'usda_504',
    name: 'USDA Section 504 Home Repair Loan & Senior Grant',
    agency: 'USDA Rural Development (Hawaiʻi)',
    kind: usdaGrant > 0 ? 'grant' : 'loan',
    eligible: usdaEligible,
    eligibilityReason: usdaEligible
      ? `Eligible in rural area (${cp.ahupuaa}) at ${amiPct}% AMI (≤50% threshold)${profile.isSenior62Plus ? ' + 62+ senior grant eligible' : ''}.`
      : !isRuralArea
        ? 'USDA 504 covers designated rural census tracts (neighbor islands and rural Windward/North Shore Oʻahu).'
        : amiPct > 50
          ? `Requires very-low income (≤50% AMI, ~$${Math.round(ami100 * 0.5).toLocaleString()} in ${countyLabel}).`
          : 'Requires owner-occupied primary residence.',
    estimatedGrantOrSubsidy: usdaGrant,
    estimatedLoanCoverage: usdaEligible ? Math.min(40000, Math.max(0, systemCost - usdaGrant)) : 0,
    aprPct: usdaEligible ? 1.0 : null,
    termYears: usdaEligible ? 20 : null,
    actionNote: '1% fixed 20-year loan up to $40,000; homeowners 62+ can receive up to $10,000 grant.',
  });

  // 5. DOH Clean Water State Revolving Fund (CWSRF) — Cluster / Community Pathway
  programs.push({
    id: 'cwsrf_cluster',
    name: 'DOH Clean Water SRF — Neighborhood Cluster Financing',
    agency: `Hawaiʻi DOH Wastewater Branch / ${countyLabel}`,
    kind: 'community',
    eligible: isInCluster,
    eligibilityReason: isInCluster
      ? 'This parcel sits inside an identified candidate cluster zone—community/county sponsorship unlocks low-cost CWSRF infrastructure funds & principal forgiveness.'
      : 'Applies when 6+ neighboring parcels organize a shared cluster wastewater system or sewer lateral petition.',
    estimatedGrantOrSubsidy: 0,
    estimatedLoanCoverage: isInCluster ? systemCost : 0,
    aprPct: isInCluster ? 1.25 : null,
    termYears: isInCluster ? 30 : null,
    actionNote: 'Share the Cluster Action Sheet with your Neighborhood Board, WAI (Wastewater Alternatives & Innovations), or County Wastewater Division.',
  });

  // Cap combined grants/subsidies at 75% of total project cost (avoid stacking Kauai grant + full CCLP subsidy blindly)
  const effectiveSubsidy =
    kauaiCountyGrant > 0 ? Math.max(kauaiCountyGrant, cclpSubsidy) : cclpSubsidy;
  const rawGrants = effectiveSubsidy + epaDesignGrant + usdaGrant;
  const totalEstimatedGrants = Math.min(Math.round(systemCost * 0.75), rawGrants);
  const netCostAfterGrants = Math.max(0, systemCost - totalEstimatedGrants);

  let bestApr = 6.75;
  let bestTerm = 15;
  if (usdaEligible) {
    bestApr = 1.0;
    bestTerm = 20;
  } else if (cclpEligible) {
    bestApr = cclpApr;
    bestTerm = 20;
  }

  return {
    countyLabel,
    amiLimit100: ami100,
    amiPct,
    baselineSystemCost: systemCost,
    totalEstimatedGrants,
    netCostAfterGrants,
    estimatedMonthlyPayment: calcMonthlyPayment(netCostAfterGrants, bestApr, bestTerm),
    bestLoanAprPct: bestApr,
    programs,
    expiredTaxCreditNotice:
      'Note: Hawaiʻi’s earlier $10,000 state cesspool income tax credit expired Dec 31, 2020. Current 2026 relief centers on HGIA CCLP (Act 204), county grant programs, EPA design aid, and CWSRF community funds.',
  };
}
