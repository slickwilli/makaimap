/**
 * Authoritative TMK normalization and parcel-level OSDS load conservation helpers.
 *
 * Background:
 * - UH/DOH HCPT Layer 32 splits multi-cesspool parcels into individual cesspool point records
 *   sharing the same 9-digit Hawaiʻi TMK (D-Z-S-PPP-PPP).
 * - DOH County OSDS layers (Infrastructure/22, 24–26) report effluent (gpd) and nutrient flux
 *   (kg/day) as PARCEL-LEVEL totals.
 * - Copying parcel-level OSDS values onto each point record on a k-cesspool parcel multiplies
 *   statewide effluent and nitrogen loads by k. Prorating parcel totals by 1/k strictly conserves
 *   parcel-level loads across regional, cluster, and statewide aggregations.
 * - Truncating a 9-digit neighbor-island TMK to 8 digits drops the final parcel digit and can
 *   cross-match distinct neighboring parcels; only exact 9-digit TMKs (and Oʻahu's unambiguous
 *   "1" + 8-digit tmk8_num reconstruction) are permitted.
 */

export type OsdsJoinMethod = 'exact_tmk9' | 'oahu_tmk8_exact' | 'unmatched';

export interface OsdsParcelRecord {
  townRaw: string | null;
  effluentGpd: number | null;
  nitrogenKgDay: number | null;
  phosphorusKgDay: number | null;
  osdsAcres: number | null;
  joinSource: 'exact_tmk9' | 'oahu_tmk8_exact';
}

export interface AllocatedOsdsLoad {
  effluentGpd: number;
  nitrogenKgDay: number;
  phosphorusKgDay: number;
  effluentSource: 'DOH OSDS' | 'Estimated (3-BR residential)';
  nitrogenSource: 'DOH OSDS' | 'Estimated (3-BR residential)';
  osdsJoinMethod: OsdsJoinMethod;
  parcelCesspoolCount: number;
}

export const DEFAULT_UNMATCHED_EFFLUENT_GPD = 600;
export const DEFAULT_UNMATCHED_NITROGEN_KG_DAY = 0.14;
export const DEFAULT_UNMATCHED_PHOSPHORUS_KG_DAY = 0.04;

/** Normalize a raw TMK string/number to a strict 9-digit string, or '' if invalid/incomplete. */
export function normalizeExactTmk9(raw: unknown): string {
  if (raw == null) return '';
  const digits = String(raw).replace(/\D/g, '');
  return digits.length === 9 ? digits : '';
}

/**
 * Reconstruct an exact 9-digit Oʻahu TMK from C&C Honolulu's 8-digit TMK integer
 * (which omits the leading island division '1'). Returns '' if invalid.
 */
export function normalizeOahuTmk8ToExact9(rawTmk8: unknown): string {
  if (rawTmk8 == null) return '';
  const digits = String(rawTmk8).replace(/\D/g, '');
  if (digits.length === 0 || digits.length > 8) return '';
  const padded = digits.padStart(8, '0');
  if (Number(padded) <= 0) return '';
  return `1${padded}`;
}

function roundTo(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

/**
 * Allocates parcel-total OSDS effluent and nutrient flux evenly across `k` HCPT cesspool points
 * sharing the same 9-digit TMK so that summing across all `k` records conserves the exact
 * parcel-level OSDS total.
 */
export function allocateParcelOsdsLoad(
  osds: OsdsParcelRecord | null,
  cesspoolsOnSameTmk: number
): AllocatedOsdsLoad {
  const k = Math.max(1, Math.round(cesspoolsOnSameTmk));
  if (!osds) {
    return {
      effluentGpd: DEFAULT_UNMATCHED_EFFLUENT_GPD,
      nitrogenKgDay: DEFAULT_UNMATCHED_NITROGEN_KG_DAY,
      phosphorusKgDay: DEFAULT_UNMATCHED_PHOSPHORUS_KG_DAY,
      effluentSource: 'Estimated (3-BR residential)',
      nitrogenSource: 'Estimated (3-BR residential)',
      osdsJoinMethod: 'unmatched',
      parcelCesspoolCount: k,
    };
  }

  const hasEff = osds.effluentGpd != null && Number.isFinite(osds.effluentGpd);
  const hasN = osds.nitrogenKgDay != null && Number.isFinite(osds.nitrogenKgDay);
  const hasP = osds.phosphorusKgDay != null && Number.isFinite(osds.phosphorusKgDay);

  return {
    effluentGpd: hasEff ? roundTo(osds.effluentGpd! / k, 2) : DEFAULT_UNMATCHED_EFFLUENT_GPD,
    nitrogenKgDay: hasN ? roundTo(osds.nitrogenKgDay! / k, 5) : DEFAULT_UNMATCHED_NITROGEN_KG_DAY,
    phosphorusKgDay: hasP
      ? roundTo(osds.phosphorusKgDay! / k, 5)
      : DEFAULT_UNMATCHED_PHOSPHORUS_KG_DAY,
    effluentSource: hasEff ? 'DOH OSDS' : 'Estimated (3-BR residential)',
    nitrogenSource: hasN ? 'DOH OSDS' : 'Estimated (3-BR residential)',
    osdsJoinMethod: osds.joinSource,
    parcelCesspoolCount: k,
  };
}
