#!/usr/bin/env node
/**
 * Fast, reproducible OSDS parcel-load reconciliation & TMK join audit against
 * authoritative Hawaiʻi Statewide GIS OSDS layers (Infrastructure/22, 24, 25, 26).
 *
 * Applies the exact same rules as scripts/fetch-hawaii-gis.mjs:
 *  1. Strict 9-digit TMK join (plus unambiguous Oʻahu "1" + 8-digit tmk8_num);
 *     rejects ambiguous 8-digit prefix fallback matches on neighbor islands.
 *  2. Enforces the <=500 mg/L implied-concentration flux unit assertion.
 *  3. Prorates parcel-total OSDS effluent/N/P across k HCPT cesspool points
 *     sharing the same 9-digit TMK (1/k each) so parcel loads are strictly conserved.
 *  4. Recomputes regional meta totals (uniqueParcelCount, multiCesspoolParcelCount,
 *     osdsExactMatchCount, osdsUnmatchedCount, totalEffluentGpd, totalNitrogenKgYr).
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const INFRA_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/Infrastructure/MapServer';
const MAX_PLAUSIBLE_FLUX_CONC_MG_L = 500;
const GALLONS_TO_LITERS = 3.785411784;

function normalizeTmk(raw) {
  if (raw == null) return '';
  return String(raw).replace(/\D/g, '').slice(0, 9);
}

function round(val, decimals = 2) {
  if (val == null || Number.isNaN(Number(val))) return null;
  const f = 10 ** decimals;
  return Math.round(Number(val) * f) / f;
}

function parseOsdsFluxKgDay(rawVal, effluentGpd, contextLabel) {
  if (rawVal == null || Number.isNaN(Number(rawVal))) return null;
  const n = Number(rawVal);
  if (n <= 0) return null;
  const eff = effluentGpd != null && Number(effluentGpd) > 0 ? Number(effluentGpd) : 600;
  const impliedMgL = (n * 1e6) / (eff * GALLONS_TO_LITERS);
  if (impliedMgL > MAX_PLAUSIBLE_FLUX_CONC_MG_L) {
    throw new Error(
      `OSDS flux unit assertion failed for ${contextLabel}: raw=${n} kg/day at ${eff} gpd implies ${impliedMgL.toFixed(0)} mg/L (> ${MAX_PLAUSIBLE_FLUX_CONC_MG_L} mg/L).`
    );
  }
  return round(n, 4);
}

async function fetchAllOsds(layerId, fields) {
  const rows = [];
  let offset = 0;
  const pageSize = 2000;
  while (true) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields: fields,
      returnGeometry: 'false',
      f: 'json',
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
    });
    const res = await fetch(`${INFRA_BASE}/${layerId}/query?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} on Infrastructure/${layerId}`);
    const json = await res.json();
    if (json.error) throw new Error(`ArcGIS error on layer ${layerId}: ${JSON.stringify(json.error)}`);
    const feats = json.features || [];
    for (const f of feats) rows.push(f.attributes);
    if (feats.length < pageSize && !json.exceededTransferLimit) break;
    offset += feats.length;
    if (feats.length === 0) break;
  }
  return rows;
}

const COUNTY_OSDS_LAYERS = [
  {
    county: 'Honolulu',
    layerId: 22,
    kind: 'oahu',
    fields: 'tmk_9,tmk8_num,cp_eff,ttl_eff,cp_nflx,ttl_n,cp_pflx,ttl_p',
    regions: ['oahu-honolulu', 'oahu-windward', 'oahu-north-leeward'],
  },
  {
    county: 'Maui',
    layerId: 24,
    kind: 'neighbor',
    fields: 'tmk,effluent,n_flux,p_flux',
    regions: ['maui-upcountry-east', 'maui-west-south'],
  },
  {
    county: 'Kauai',
    layerId: 25,
    kind: 'neighbor',
    fields: 'tmk,effluent,n_flux,p_flux',
    regions: ['kauai-south-west', 'kauai-east-north'],
  },
  {
    county: 'Hawaii',
    layerId: 26,
    kind: 'neighbor',
    fields: 'tmk,effluent,n_flux,p_flux',
    regions: ['hawaii-puna', 'hawaii-hilo-hamakua', 'hawaii-kohala-waimea', 'hawaii-kona-kau'],
  },
];

async function main() {
  const dataDir = path.resolve('public/data');
  let swRecords = 0;
  let swUniqueTmks = 0;
  let swMultiTmks = 0;
  let swExact = 0;
  let swOahu8 = 0;
  let swUnmatched = 0;
  let swEffGpd = 0;
  let swNKgYr = 0;

  for (const cfg of COUNTY_OSDS_LAYERS) {
    console.log(`Fetching Infrastructure/${cfg.layerId} (${cfg.county} OSDS)...`);
    const rows = await fetchAllOsds(cfg.layerId, cfg.fields);
    const osdsByTmk9 = new Map();

    for (const a of rows) {
      if (cfg.kind === 'oahu') {
        let t9 = normalizeTmk(a.tmk_9);
        let joinSource = 'exact_tmk9';
        if (t9.length !== 9 && a.tmk8_num != null) {
          const d8 = String(a.tmk8_num).replace(/\D/g, '').padStart(8, '0').slice(0, 8);
          if (d8.length === 8 && Number(d8) > 0) {
            t9 = `1${d8}`;
            joinSource = 'oahu_tmk8_exact';
          }
        }
        if (t9.length !== 9) continue;
        const effluentGpd = round(a.cp_eff ?? a.ttl_eff, 1);
        const rec = {
          effluentGpd,
          nitrogenKgDay: parseOsdsFluxKgDay(a.cp_nflx ?? a.ttl_n, effluentGpd, `Oahu ${t9} N`),
          phosphorusKgDay: parseOsdsFluxKgDay(a.cp_pflx ?? a.ttl_p, effluentGpd, `Oahu ${t9} P`),
          joinSource,
        };
        if (!osdsByTmk9.has(t9)) osdsByTmk9.set(t9, rec);
      } else {
        const t9 = normalizeTmk(a.tmk);
        if (t9.length !== 9) continue;
        const effluentGpd = round(a.effluent, 1);
        const rec = {
          effluentGpd,
          nitrogenKgDay: parseOsdsFluxKgDay(a.n_flux, effluentGpd, `${cfg.county} ${t9} N`),
          phosphorusKgDay: parseOsdsFluxKgDay(a.p_flux, effluentGpd, `${cfg.county} ${t9} P`),
          joinSource: 'exact_tmk9',
        };
        if (!osdsByTmk9.has(t9)) osdsByTmk9.set(t9, rec);
      }
    }

    // Count cesspools per TMK across ALL regions of the county (handles any edge case where a TMK spans zones)
    const datasets = [];
    const countyTmkCounts = new Map();
    for (const rid of cfg.regions) {
      const filePath = path.join(dataDir, `${rid}.json`);
      const ds = JSON.parse(await fs.readFile(filePath, 'utf8'));
      datasets.push({ rid, filePath, ds });
      for (const cp of ds.cesspools) {
        const t9 = normalizeTmk(cp.tmk);
        if (t9.length === 9) {
          countyTmkCounts.set(t9, (countyTmkCounts.get(t9) || 0) + 1);
        }
      }
    }

    for (const { rid, filePath, ds } of datasets) {
      let osdsMatchedCount = 0;
      let osdsNitrogenMatchedCount = 0;
      let osdsExactMatchCount = 0;
      let osdsUnmatchedCount = 0;
      let totalEffluentGpd = 0;
      let totalNitrogenKgYr = 0;
      const uniqueTmks = new Set();
      const multiTmks = new Set();

      for (const cp of ds.cesspools) {
        const t9 = normalizeTmk(cp.tmk);
        const k = t9.length === 9 ? (countyTmkCounts.get(t9) || 1) : 1;
        const osds = t9.length === 9 ? (osdsByTmk9.get(t9) || null) : null;

        if (t9) {
          uniqueTmks.add(t9);
          if (k > 1) multiTmks.add(t9);
        }

        cp.effluentGpd = osds?.effluentGpd != null ? round(osds.effluentGpd / k, 2) : 600;
        cp.nitrogenKgDay = osds?.nitrogenKgDay != null ? round(osds.nitrogenKgDay / k, 5) : 0.14;
        cp.phosphorusKgDay = osds?.phosphorusKgDay != null ? round(osds.phosphorusKgDay / k, 5) : 0.04;
        cp.effluentSource = osds?.effluentGpd != null ? 'DOH OSDS' : 'Estimated (3-BR residential)';
        cp.nitrogenSource = osds?.nitrogenKgDay != null ? 'DOH OSDS' : 'Estimated (3-BR residential)';
        cp.parcelCesspoolCount = k;
        cp.osdsJoinMethod = osds ? osds.joinSource : 'unmatched';

        if (cp.effluentSource === 'DOH OSDS') osdsMatchedCount++;
        if (cp.nitrogenSource === 'DOH OSDS') osdsNitrogenMatchedCount++;
        if (cp.osdsJoinMethod === 'exact_tmk9') {
          osdsExactMatchCount++;
          swExact++;
        } else if (cp.osdsJoinMethod === 'oahu_tmk8_exact') {
          osdsExactMatchCount++;
          swOahu8++;
        } else {
          osdsUnmatchedCount++;
          swUnmatched++;
        }

        totalEffluentGpd += cp.effluentGpd;
        totalNitrogenKgYr += cp.nitrogenKgDay * 365;
      }

      ds.meta.uniqueParcelCount = uniqueTmks.size;
      ds.meta.multiCesspoolParcelCount = multiTmks.size;
      ds.meta.osdsMatchedCount = osdsMatchedCount;
      ds.meta.osdsNitrogenMatchedCount = osdsNitrogenMatchedCount;
      ds.meta.osdsExactMatchCount = osdsExactMatchCount;
      ds.meta.osdsUnmatchedCount = osdsUnmatchedCount;
      ds.meta.totalEffluentGpd = Math.round(totalEffluentGpd);
      ds.meta.totalNitrogenKgYr = Math.round(totalNitrogenKgYr);

      await fs.writeFile(filePath, JSON.stringify(ds), 'utf8');

      swRecords += ds.cesspools.length;
      swUniqueTmks += uniqueTmks.size;
      swMultiTmks += multiTmks.size;
      swEffGpd += totalEffluentGpd;
      swNKgYr += totalNitrogenKgYr;

      console.log(
        `  ${rid.padEnd(22)}: ${String(ds.cesspools.length).padStart(5)} CPs / ${String(uniqueTmks.size).padStart(5)} TMKs (${multiTmks.size} multi) | exact=${osdsExactMatchCount}, unm=${osdsUnmatchedCount} | ${(totalEffluentGpd / 1e6).toFixed(2)} MGD, ${(totalNitrogenKgYr / 1e3).toFixed(1)} t/yr N`
      );
    }
  }

  console.log('\n=== Statewide Parcel-Conserved OSDS Reconciliation Complete ===');
  console.log(
    JSON.stringify(
      {
        totalCesspools: swRecords,
        uniqueParcels: swUniqueTmks,
        multiCesspoolParcels: swMultiTmks,
        exactTmk9Matches: swExact,
        oahuTmk8ExactMatches: swOahu8,
        unmatched: swUnmatched,
        exactMatchPct: +(((swExact + swOahu8) / swRecords) * 100).toFixed(2),
        totalEffluentMgd: +(swEffGpd / 1e6).toFixed(2),
        totalNitrogenKgYrM: +(swNKgYr / 1e6).toFixed(3),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('OSDS reconciliation failed:', err);
  process.exit(1);
});
