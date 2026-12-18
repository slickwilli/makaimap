#!/usr/bin/env node
/**
 * 100% Statewide Hawaiʻi GIS (geodata.hawaii.gov) & County GIS ingestion pipeline
 * for MakaiMap (makaimap.org) — covers all 82,141 HCPT cesspools across 11 regions
 * partitioned by official Hawaiʻi TMK Zones (zero gaps, zero duplicates).
 *
 * Usage:
 *   node scripts/fetch-hawaii-gis.mjs all
 *   node scripts/fetch-hawaii-gis.mjs oahu-windward
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const AHUPUAA_DIACRITICS = {
  KAHALUU: 'Kahaluʻu',
  HEEIA: 'Heʻeia',
  KANEOHE: 'Kāneʻohe',
  KAILUA: 'Kailua',
  WAIMANALO: 'Waimānalo',
  WAIAHOLE: 'Waiāhole',
  WAIKANE: 'Waikāne',
  KAALAEA: 'Kaʻalaea',
  AHUIMANU: 'ʻĀhuimanu',
  WAIHEE: 'Waiheʻe',
  KAAAWA: 'Kaʻaʻawa',
  KUALOA: 'Kualoa',
  HAKIPUU: 'Hakipuʻu',
  LAIE: 'Lāʻie',
  KAHUKU: 'Kahuku',
  HAUULA: 'Hauʻula',
  PUNALUU: 'Punaluʻu',
  HALEIWA: 'Haleʻiwa',
  WAIALUA: 'Waialua',
  WAIANAE: 'Waiʻanae',
  NANAKULI: 'Nānākuli',
  MAKAHA: 'Mākaha',
  EWA: 'ʻEwa',
  MANOA: 'Mānoa',
  NUUANU: 'Nuʻuanu',
  KAPAA: 'Kapaʻa',
  WAILUA: 'Wailua',
  ANAHOLA: 'Anahola',
  HANAMAULU: 'Hanamāʻulu',
  WAIPOULI: 'Waipouli',
  KILAUEA: 'Kīlauea',
  HANALEI: 'Hanalei',
  HAENA: 'Hāʻena',
  LIHUE: 'Līhuʻe',
  KOLOA: 'Kōloa',
  KALAHEO: 'Kalāheo',
  HANAPEPE: 'Hanapēpē',
  WAIMEA: 'Waimea',
  KEKAHA: 'Kekaha',
  PAIA: 'Pāʻia',
  HAIKU: 'Haʻikū',
  MAKAWAO: 'Makawao',
  KIHEI: 'Kīhei',
  KULA: 'Kula',
  HANA: 'Hāna',
  LAHAINA: 'Lāhainā',
  NAPILI: 'Nāpili',
  KEAUHOU: 'Keauhou',
  HOLUALOA: 'Hōlualoa',
  HONOKOHAU: 'Honokōhau',
  KEALAKEHE: 'Kealakehe',
  LANIHAU: 'Lanihau',
  PAHOEHOE: 'Pāhoehoe',
  LAALOA: 'Laʻaloa',
  KEAAU: 'Keaʻau',
  PAHOA: 'Pāhoa',
  KALAPANA: 'Kalapana',
  HILO: 'Hilo',
  HONOKAA: 'Honokaʻa',
  PAAUILO: 'Paʻauilo',
  WAIKOLOA: 'Waikoloa',
  KAPAAU: 'Kapaʻau',
  NAALEHU: 'Nāʻālehu',
  PAHALA: 'Pāhala',
};

const REGIONS = {
  // === OʻAHU (Honolulu County: 8,135 cesspools — Zones 11–19) ===
  'oahu-windward': {
    id: 'oahu-windward',
    name: 'Windward & Koʻolauloa Oʻahu',
    shortName: 'Oʻahu · Windward & Koʻolauloa',
    subtitle: 'Waimānalo · Kailua · Kāneʻohe · Kahaluʻu · Lāʻie · Kahuku',
    county: 'Honolulu',
    island: 'Oahu',
    hcptIsland: 'Oahu',
    tmkZones: [14, 15],
    zoom: 10.9,
    osdsLayerId: 22,
    osdsKind: 'oahu',
    parcelsLayerId: 11,
    parcelTmkField: 'tmk9txt',
    zoningLayerId: 3,
    zoningFields: ['zone_class', 'zoning_des'],
    dfirmLayerId: 5,
    hasHonoluluSewerMains: true,
    hasHonoluluAddresses: true,
  },
  'oahu-north-leeward': {
    id: 'oahu-north-leeward',
    name: 'North Shore, Central & Leeward Oʻahu',
    shortName: 'Oʻahu · North Shore & Leeward',
    subtitle: 'Haleʻiwa · Waialua · Wahiawā · Waiʻanae · ʻEwa',
    county: 'Honolulu',
    island: 'Oahu',
    hcptIsland: 'Oahu',
    tmkZones: [16, 17, 18, 19],
    zoom: 10.6,
    osdsLayerId: 22,
    osdsKind: 'oahu',
    parcelsLayerId: 11,
    parcelTmkField: 'tmk9txt',
    zoningLayerId: 3,
    zoningFields: ['zone_class', 'zoning_des'],
    dfirmLayerId: 5,
    hasHonoluluSewerMains: true,
    hasHonoluluAddresses: true,
  },
  'oahu-honolulu': {
    id: 'oahu-honolulu',
    name: 'Honolulu & East Oʻahu',
    shortName: 'Oʻahu · Honolulu & East',
    subtitle: 'Kalihi · Nuʻuanu · Mānoa · Kaimukī · Hawaiʻi Kai',
    county: 'Honolulu',
    island: 'Oahu',
    hcptIsland: 'Oahu',
    tmkZones: [11, 12, 13],
    zoom: 11.4,
    osdsLayerId: 22,
    osdsKind: 'oahu',
    parcelsLayerId: 11,
    parcelTmkField: 'tmk9txt',
    zoningLayerId: 3,
    zoningFields: ['zone_class', 'zoning_des'],
    dfirmLayerId: 5,
    hasHonoluluSewerMains: true,
    hasHonoluluAddresses: true,
  },

  // === KAUAʻI (Kauaʻi County: 14,301 cesspools — Zones 41–45) ===
  'kauai-east-north': {
    id: 'kauai-east-north',
    name: 'East & North Shore Kauaʻi',
    shortName: 'Kauaʻi · East & North Shore',
    subtitle: 'Kapaʻa · Wailua · Anahola · Kīlauea · Hanalei · Hāʻena',
    county: 'Kauai',
    island: 'Kauai',
    hcptIsland: 'Kauai',
    tmkZones: [44, 45],
    zoom: 10.9,
    osdsLayerId: 25,
    osdsKind: 'neighbor',
    parcelsLayerId: 9,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 29,
    zoningFields: ['zoning', 'description'],
    dfirmLayerId: 8,
  },
  'kauai-south-west': {
    id: 'kauai-south-west',
    name: 'Līhuʻe, South & West Kauaʻi',
    shortName: 'Kauaʻi · Līhuʻe, South & West',
    subtitle: 'Līhuʻe · Kōloa · Poʻipū · Kalāheo · Hanapēpē · Waimea · Kekaha',
    county: 'Kauai',
    island: 'Kauai',
    hcptIsland: 'Kauai',
    tmkZones: [41, 42, 43],
    zoom: 10.8,
    osdsLayerId: 25,
    osdsKind: 'neighbor',
    parcelsLayerId: 9,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 29,
    zoningFields: ['zoning', 'description'],
    dfirmLayerId: 8,
  },

  // === MAUI (Maui County: 11,105 cesspools — Zones 21–24) ===
  'maui-upcountry-east': {
    id: 'maui-upcountry-east',
    name: 'Upcountry, North & East Maui',
    shortName: 'Maui · Upcountry, Haʻikū & Hāna',
    subtitle: 'Makawao · Kula · Pukalani · Haʻikū · Pāʻia · Hāna',
    county: 'Maui',
    island: 'Maui',
    hcptIsland: 'Maui',
    tmkZones: [21, 22],
    zoom: 10.4,
    osdsLayerId: 24,
    osdsKind: 'neighbor',
    parcelsLayerId: 30,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 33,
    zoningFields: ['zone_code', 'zone_dist'],
    dfirmLayerId: 4,
  },
  'maui-west-south': {
    id: 'maui-west-south',
    name: 'West, Central & South Maui',
    shortName: 'Maui · West, Central & Kīhei',
    subtitle: 'Lāhainā · Nāpili · Wailuku · Kahului · Kīhei',
    county: 'Maui',
    island: 'Maui',
    hcptIsland: 'Maui',
    tmkZones: [23, 24],
    zoom: 10.7,
    osdsLayerId: 24,
    osdsKind: 'neighbor',
    parcelsLayerId: 30,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 33,
    zoningFields: ['zone_code', 'zone_dist'],
    dfirmLayerId: 4,
  },

  // === HAWAIʻI ISLAND (Hawaiʻi County: 48,600 cesspools — Zones 31–39) ===
  'hawaii-puna': {
    id: 'hawaii-puna',
    name: 'Puna (Hawaiʻi Island)',
    shortName: 'Hawaiʻi Island · Puna',
    subtitle: 'Keaʻau · HPP · Pāhoa · Kalapana · Volcano',
    county: 'Hawaii',
    island: 'Hawaii',
    hcptIsland: 'BI',
    tmkZones: [31],
    zoom: 10.4,
    osdsLayerId: 26,
    osdsKind: 'neighbor',
    parcelsLayerId: 5,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 2,
    zoningFields: ['zone', 'district'],
    dfirmLayerId: 14,
  },
  'hawaii-hilo-hamakua': {
    id: 'hawaii-hilo-hamakua',
    name: 'Hilo & Hāmākua',
    shortName: 'Hawaiʻi Island · Hilo & Hāmākua',
    subtitle: 'Hilo · Pepeʻekeo · Laupāhoehoe · Paʻauilo · Honokaʻa',
    county: 'Hawaii',
    island: 'Hawaii',
    hcptIsland: 'BI',
    tmkZones: [32, 33, 34],
    zoom: 10.1,
    osdsLayerId: 26,
    osdsKind: 'neighbor',
    parcelsLayerId: 5,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 2,
    zoningFields: ['zone', 'district'],
    dfirmLayerId: 14,
  },
  'hawaii-kohala-waimea': {
    id: 'hawaii-kohala-waimea',
    name: 'North & South Kohala (Waimea)',
    shortName: 'Hawaiʻi Island · Kohala & Waimea',
    subtitle: 'Waimea · Waikoloa · Kawaihae · Hāwī · Kapaʻau',
    county: 'Hawaii',
    island: 'Hawaii',
    hcptIsland: 'BI',
    tmkZones: [35, 36],
    zoom: 10.5,
    osdsLayerId: 26,
    osdsKind: 'neighbor',
    parcelsLayerId: 5,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 2,
    zoningFields: ['zone', 'district'],
    dfirmLayerId: 14,
  },
  'hawaii-kona-kau': {
    id: 'hawaii-kona-kau',
    name: 'Kona & Kaʻū',
    shortName: 'Hawaiʻi Island · Kona & Kaʻū',
    subtitle: 'Kailua-Kona · Hōlualoa · Captain Cook · Ocean View · Nāʻālehu',
    county: 'Hawaii',
    island: 'Hawaii',
    hcptIsland: 'BI',
    tmkZones: [37, 38, 39],
    zoom: 9.8,
    osdsLayerId: 26,
    osdsKind: 'neighbor',
    parcelsLayerId: 5,
    parcelTmkField: 'tmk_txt',
    zoningLayerId: 2,
    zoningFields: ['zone', 'district'],
    dfirmLayerId: 14,
  },
};

const INFRA_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/Infrastructure/MapServer';
const PARCELS_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer';
const FRESHWATER_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/FreshWater/MapServer';
const HAZARDS_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/Hazards/MapServer';
const CULTURAL_BASE = 'https://geodata.hawaii.gov/arcgis/rest/services/HistoricCultural/MapServer';
const HONOLULU_UTILITIES_BASE =
  'https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services/Utilities/FeatureServer';
const HONOLULU_CADASTRAL_BASE =
  'https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services/Cadastral_2020/FeatureServer';

const DEG_LAT_M = 111320;

async function fetchWithRetry(url, options, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return res;
      if (attempt === retries) {
        throw new Error(`ArcGIS HTTP ${res.status} for ${url}: ${(await res.text()).slice(0, 200)}`);
      }
    } catch (err) {
      if (attempt === retries) throw err;
    }
    await new Promise((r) => setTimeout(r, 700 * attempt));
  }
}

async function queryArcGISAll(
  serviceBase,
  layerId,
  {
    bbox,
    outFields = '*',
    where = '1=1',
    returnGeometry = true,
    maxPages = 35,
    pageSize = 1000,
    maxAllowableOffset,
  } = {}
) {
  const allFeatures = [];
  let offset = 0;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where,
      outFields,
      returnGeometry: String(returnGeometry),
      outSR: '4326',
      f: 'json',
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
    });

    if (maxAllowableOffset != null) {
      params.set('maxAllowableOffset', String(maxAllowableOffset));
    }

    if (bbox) {
      params.set('geometry', bbox.join(','));
      params.set('geometryType', 'esriGeometryEnvelope');
      params.set('inSR', '4326');
      params.set('spatialRel', 'esriSpatialRelIntersects');
    }

    const url = `${serviceBase}/${layerId}/query`;
    const res = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const data = await res.json();
    if (data.error) {
      throw new Error(`ArcGIS error on ${serviceBase}/${layerId}: ${JSON.stringify(data.error)}`);
    }

    const features = data.features || [];
    allFeatures.push(...features);

    if (!data.exceededTransferLimit && features.length < pageSize) {
      break;
    }
    offset += features.length;
    if (features.length === 0) break;
  }

  return allFeatures;
}

function normalizeTmk(raw) {
  if (raw == null) return '';
  return String(raw).replace(/\D/g, '').slice(0, 9);
}

function round(val, digits = 2) {
  if (val == null || Number.isNaN(Number(val))) return null;
  const n = Number(val);
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function haversineMeters(lon1, lat1, lon2, lat2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computePolygonBbox(rings) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of rings) {
    for (const pt of ring) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  return [minX, minY, maxX, maxY];
}

function indexPolygons(features) {
  const indexed = [];
  for (const f of features) {
    const rings = f.geometry?.rings;
    if (!rings || rings.length === 0) continue;
    indexed.push({ attrs: f.attributes || {}, rings, bbox: computePolygonBbox(rings) });
  }
  return indexed;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function findContainingPolygon(lon, lat, indexedPolys) {
  for (const poly of indexedPolys) {
    const [minX, minY, maxX, maxY] = poly.bbox;
    if (lon < minX || lon > maxX || lat < minY || lat > maxY) continue;
    let inside = false;
    for (const ring of poly.rings) {
      if (pointInRing(lon, lat, ring)) inside = !inside;
    }
    if (inside) return poly.attrs;
  }
  return null;
}

function pointToSegmentMeters(lon, lat, x1, y1, x2, y2, degLonM) {
  const px = (lon - x1) * degLonM;
  const py = (lat - y1) * DEG_LAT_M;
  const dx = (x2 - x1) * degLonM;
  const dy = (y2 - y1) * DEG_LAT_M;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  return Math.hypot(px - t * dx, py - t * dy);
}

function indexSewerLines(features) {
  const indexed = [];
  for (const f of features) {
    const paths = f.geometry?.paths;
    if (!paths || paths.length === 0) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of paths) {
      for (const pt of p) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    indexed.push({ attrs: f.attributes || {}, paths, bbox: [minX, minY, maxX, maxY] });
  }
  return indexed;
}

function findNearestSewerMain(lon, lat, indexedLines, degLonM) {
  if (indexedLines.length === 0) return null;
  let bestDistM = Infinity;
  let bestAttrs = null;

  for (const line of indexedLines) {
    const [minX, minY, maxX, maxY] = line.bbox;
    const dxDeg = lon < minX ? minX - lon : lon > maxX ? lon - maxX : 0;
    const dyDeg = lat < minY ? minY - lat : lat > maxY ? lat - maxY : 0;
    if (Math.hypot(dxDeg * degLonM, dyDeg * DEG_LAT_M) >= bestDistM) continue;

    for (const p of line.paths) {
      for (let i = 0; i < p.length - 1; i++) {
        const d = pointToSegmentMeters(lon, lat, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], degLonM);
        if (d < bestDistM) {
          bestDistM = d;
          bestAttrs = line.attrs;
        }
      }
    }
  }

  return Number.isFinite(bestDistM) ? { distM: Math.round(bestDistM), attrs: bestAttrs } : null;
}

function titleCase(str) {
  return String(str)
    .toLowerCase()
    .replace(/(^|[\s\-/])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase())
    .replace(/([ʻāēīōū])([A-Z])/g, (_, p, c) => p + c.toLowerCase());
}

function formatAhupuaa(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const key = s.toUpperCase().replace(/[^A-Z]/g, '');
  return AHUPUAA_DIACRITICS[key] || titleCase(s);
}

function parsePriorityLevel(block, fallbackBg, pointAttrs) {
  const rank = block?.finRank ?? fallbackBg?.finRank;
  if (rank === 1 || rank === 2 || rank === 3) return rank;

  const cat = String(block?.finalCat ?? fallbackBg?.finalCat ?? '').toLowerCase();
  if (cat.includes('high')) return 1;
  if (cat.includes('med')) return 2;
  if (cat.includes('low')) return 3;

  if (
    pointAttrs.in_2017_cp_zone ||
    pointAttrs.inslr2050 ||
    pointAttrs.in_wellcz_b ||
    (pointAttrs.dist2_coast_m != null && pointAttrs.dist2_coast_m < 150) ||
    (pointAttrs.dep_to_water_m != null && pointAttrs.dep_to_water_m < 2)
  ) {
    return 1;
  }
  if (
    (pointAttrs.dist2_streams_m != null && pointAttrs.dist2_streams_m < 150) ||
    (pointAttrs.dist2_coast_m != null && pointAttrs.dist2_coast_m < 500)
  ) {
    return 2;
  }
  return 3;
}

function roundCoordsRing(ring, digits = 5) {
  const f = 10 ** digits;
  return ring.map((pt) => [Math.round(pt[0] * f) / f, Math.round(pt[1] * f) / f]);
}

/**
 * All four DOH County OSDS layers (Infrastructure/MapServer/22, 24, 25, 26)
 * report nitrogen & phosphorus flux natively in kg/day (~0.137–0.139 kg N/day
 * for a 600 gpd cesspool, ~60 mg/L N).
 *
 * Build-time unit assertion: fails fast if any record exceeds 25 kg/day or implies
 * >500 mg/L N/P concentration (which would indicate an upstream unit change to g/day).
 * Returns null when missing/non-positive so nitrogen fallback is tracked explicitly.
 */
function parseOsdsFluxKgDay(val, effluentGpd, label) {
  if (val == null || val === '' || Number.isNaN(Number(val)) || Number(val) <= 0) return null;
  const n = Number(val);
  if (n > 25) {
    throw new Error(
      `OSDS flux unit assertion failed (${label}): ${n} kg/day exceeds 25 kg/day sanity ceiling — check upstream units`
    );
  }
  if (effluentGpd != null && effluentGpd > 0) {
    const impliedMgL = (n * 1e6) / (effluentGpd * 3.78541);
    if (impliedMgL > 500) {
      throw new Error(
        `OSDS flux concentration assertion failed (${label}): ${n} kg/day over ${effluentGpd} gpd implies ${Math.round(impliedMgL)} mg/L (>500 mg/L) — check upstream units`
      );
    }
  }
  return round(n, 3);
}

function buildTmkZoneWhere(hcptIsland, zones) {
  const clauses = zones.map((z) => `(tmk >= ${z * 10000000} AND tmk < ${(z + 1) * 10000000})`);
  return `island = '${hcptIsland}' AND (${clauses.join(' OR ')})`;
}

async function runPool(items, concurrency, fn) {
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await fn(items[cur], cur);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

async function fetchRegion(region, allWwtps) {
  console.log(`\n========================================`);
  console.log(`Fetching ${region.name} (${region.county} County · TMK Zones ${region.tmkZones.join(',')})...`);

  // 1. HCPT Cesspool points by exact TMK Zone (100% lossless, zero overlap)
  const where = buildTmkZoneWhere(region.hcptIsland, region.tmkZones);
  const hcptPoints = await queryArcGISAll(INFRA_BASE, 32, {
    where,
    outFields: [
      'objectid', 'tmk', 'blockbk_id', 'blockgp_id',
      'dist2_coast_m', 'dist2_munwells_m', 'dist2_domwells_m',
      'dist2_streams_m', 'dist2_wetlands_m',
      'nrcs_dtobrock', 'nrcs_floodfreq', 'nrcs_septic_dominant',
      'nrcs_ksat_rep', 'rainfall_in', 'slope_deg',
      'osds_density_peracre', 'elevation_m', 'dep_to_water_m',
      'inslr2030', 'inslr2050', 'inslr2100', 'in_wellcz_b', 'in_wellcz_c',
      'rfish_rank', 'coral_rank', 'swim_beach', 'in_2017_cp_zone',
    ].join(','),
    maxPages: 30,
  });
  console.log(`  HCPT points fetched: ${hcptPoints.length}`);

  // Compute exact tight bbox & center from actual points
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  let sumLon = 0, sumLat = 0;
  for (const f of hcptPoints) {
    const x = f.geometry?.x;
    const y = f.geometry?.y;
    if (x == null || y == null) continue;
    if (x < minLon) minLon = x;
    if (x > maxLon) maxLon = x;
    if (y < minLat) minLat = y;
    if (y > maxLat) maxLat = y;
    sumLon += x;
    sumLat += y;
  }
  const pad = 0.008;
  const bbox = [
    round(minLon - pad, 4),
    round(minLat - pad, 4),
    round(maxLon + pad, 4),
    round(maxLat + pad, 4),
  ];
  const center = [round(sumLon / hcptPoints.length, 4), round(sumLat / hcptPoints.length, 4)];
  const degLonM = DEG_LAT_M * Math.cos((center[1] * Math.PI) / 180);

  // 2. Parallel environmental & administrative overlays scoped to exact region bbox
  const osdsFields =
    region.osdsKind === 'oahu'
      ? 'tmk_9,tmk8_num,acres,cp_eff,cp_nflx,cp_pflx,ttl_eff,ttl_n,ttl_p,towns'
      : 'tmk,gisacres,effluent,n_flux,p_flux';

  const [
    hcptBlocks,
    hcptBlockGroups,
    osdsFeatures,
    smaFeatures,
    uicFeatures,
    zoningFeatures,
    dfirmFeatures,
    ahupuaaFeatures,
  ] = await Promise.all([
    queryArcGISAll(INFRA_BASE, 33, {
      bbox,
      outFields: 'blockbk_id,final_prio,final_cat_,fin_rank',
      returnGeometry: false,
      maxPages: 10,
    }),
    queryArcGISAll(INFRA_BASE, 34, {
      bbox,
      outFields: '*',
      returnGeometry: false,
      maxPages: 5,
    }),
    queryArcGISAll(INFRA_BASE, region.osdsLayerId, {
      bbox,
      outFields: osdsFields,
      returnGeometry: false,
      maxPages: 30,
    }),
    queryArcGISAll(PARCELS_BASE, 21, {
      bbox,
      outFields: 'objectid',
      returnGeometry: true,
      maxPages: 6,
      maxAllowableOffset: 0.0001,
    }),
    queryArcGISAll(FRESHWATER_BASE, 17, {
      bbox,
      outFields: 'uic_code',
      returnGeometry: true,
      maxPages: 5,
      maxAllowableOffset: 0.00012,
    }),
    queryArcGISAll(PARCELS_BASE, region.zoningLayerId, {
      bbox,
      outFields: region.zoningFields.join(','),
      returnGeometry: true,
      maxPages: 15,
      maxAllowableOffset: 0.00008,
    }),
    queryArcGISAll(HAZARDS_BASE, region.dfirmLayerId, {
      bbox,
      outFields: 'fld_zone,sfha_tf',
      returnGeometry: true,
      maxPages: 15,
      pageSize: 2000,
      maxAllowableOffset: 0.00008,
    }),
    queryArcGISAll(CULTURAL_BASE, 1, {
      bbox,
      outFields: 'ahupuaa,moku',
      returnGeometry: true,
      maxPages: 6,
      maxAllowableOffset: 0.00015,
    }),
  ]);

  console.log(
    `  Overlays: blocks=${hcptBlocks.length}, osds=${osdsFeatures.length}, zoning=${zoningFeatures.length}, dfirm=${dfirmFeatures.length}, ahupuaa=${ahupuaaFeatures.length}`
  );

  // Optional C&C Honolulu Sewer Mains for Oʻahu regions
  let sewerFeatures = [];
  if (region.hasHonoluluSewerMains) {
    // Query municipal sewer mains intersecting the region bbox (cap at 14,000 segments to stay compact)
    const rawSewers = await queryArcGISAll(HONOLULU_UTILITIES_BASE, 1, {
      bbox,
      where: "STATUS IS NULL OR (STATUS <> 'ABANDONED' AND STATUS <> 'REMOVED')",
      outFields: 'OBJECTID,DIAMETER,OWNER',
      returnGeometry: true,
      maxPages: 7,
      pageSize: 2000,
      maxAllowableOffset: 0.00006,
    });
    sewerFeatures = rawSewers;
    console.log(`  C&C Sewer Mains: ${sewerFeatures.length}`);
  }

  // Index OSDS strictly by exact 9-digit TMK (reject ambiguous 8-digit prefix fallback
  // which strips the final parcel digit on neighbor islands and cross-matches neighbors).
  const osdsByTmk9 = new Map();
  for (const o of osdsFeatures) {
    const a = o.attributes;
    if (region.osdsKind === 'oahu') {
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
        townRaw: a.towns ? String(a.towns).trim() : null,
        effluentGpd,
        nitrogenKgDay: parseOsdsFluxKgDay(a.cp_nflx ?? a.ttl_n, effluentGpd, `Oahu TMK ${t9} N`),
        phosphorusKgDay: parseOsdsFluxKgDay(a.cp_pflx ?? a.ttl_p, effluentGpd, `Oahu TMK ${t9} P`),
        osdsAcres: round(a.acres, 3),
        joinSource,
      };
      if (!osdsByTmk9.has(t9)) osdsByTmk9.set(t9, rec);
    } else {
      const t9 = normalizeTmk(a.tmk);
      if (t9.length !== 9) continue;
      const effluentGpd = round(a.effluent, 1);
      const rec = {
        townRaw: null,
        effluentGpd,
        nitrogenKgDay: parseOsdsFluxKgDay(a.n_flux, effluentGpd, `${region.county} TMK ${t9} N`),
        phosphorusKgDay: parseOsdsFluxKgDay(a.p_flux, effluentGpd, `${region.county} TMK ${t9} P`),
        osdsAcres: round(a.gisacres, 3),
        joinSource: 'exact_tmk9',
      };
      if (!osdsByTmk9.has(t9)) osdsByTmk9.set(t9, rec);
    }
  }

  // Count how many HCPT cesspool point records share each 9-digit TMK so parcel-total OSDS
  // effluent and nitrogen flux are prorated (1/k) rather than double-counted across points.
  const cesspoolsOnTmk = new Map();
  for (const f of hcptPoints) {
    if (f.geometry?.x == null || f.geometry?.y == null) continue;
    const t9 = normalizeTmk(f.attributes?.tmk);
    if (t9.length === 9) {
      cesspoolsOnTmk.set(t9, (cesspoolsOnTmk.get(t9) || 0) + 1);
    }
  }

  // Unique TMKs
  const uniqueTmks = [
    ...new Set(hcptPoints.map((f) => normalizeTmk(f.attributes?.tmk)).filter((t) => t.length >= 8)),
  ];

  // Fetch TMK Parcel Polygons & Metadata in parallel batches (concurrency 5)
  console.log(`  Fetching TMK parcel polygons for ${uniqueTmks.length} TMKs...`);
  const parcelMap = new Map();
  const parcelFields =
    region.parcelTmkField === 'tmk9txt'
      ? 'tmk9txt,tmk,gisacres,rec_area_sf,qpub_link'
      : 'tmk_txt,tmk,gisacres,taxacres,qpub_link';

  const parcelChunks = [];
  for (let i = 0; i < uniqueTmks.length; i += 140) {
    parcelChunks.push(uniqueTmks.slice(i, i + 140));
  }
  await runPool(parcelChunks, 5, async (chunk) => {
    const inList = chunk.map((t) => `'${t}'`).join(',');
    const parcelFeatures = await queryArcGISAll(PARCELS_BASE, region.parcelsLayerId, {
      where: `${region.parcelTmkField} IN (${inList})`,
      outFields: parcelFields,
      returnGeometry: true,
      maxPages: 2,
      maxAllowableOffset: 0.000018,
    });
    for (const pf of parcelFeatures) {
      const a = pf.attributes;
      const key = normalizeTmk(a[region.parcelTmkField] || a.tmk);
      if (key) {
        const acres = a.gisacres ?? a.taxacres;
        parcelMap.set(key, {
          lotAreaSqFt: a.rec_area_sf
            ? Math.round(Number(a.rec_area_sf))
            : acres
              ? Math.round(Number(acres) * 43560)
              : null,
          qpubLink: a.qpub_link || null,
          rings: pf.geometry?.rings || null,
        });
      }
    }
  });
  console.log(`  Matched TMK parcel polygons: ${parcelMap.size}`);

  // Fetch Official Honolulu DPP Street Addresses for Oʻahu regions
  const addressByTmk = new Map();
  if (region.hasHonoluluAddresses) {
    const tmk8Ints = [
      ...new Set(
        uniqueTmks
          .map((t) => (t.length === 9 && t.startsWith('1') ? Number(t.slice(1)) : Number(t)))
          .filter((n) => Number.isFinite(n) && n > 0)
      ),
    ];
    console.log(`  Fetching Honolulu DPP Address Points for ${tmk8Ints.length} TMKs...`);
    const addrChunks = [];
    for (let i = 0; i < tmk8Ints.length; i += 120) {
      addrChunks.push(tmk8Ints.slice(i, i + 120));
    }
    await runPool(addrChunks, 5, async (chunk) => {
      const addrFeats = await queryArcGISAll(HONOLULU_CADASTRAL_BASE, 3, {
        where: `tmk IN (${chunk.join(',')})`,
        outFields: 'tmk,geocodeadd,city,zip',
        returnGeometry: false,
        maxPages: 2,
        pageSize: 2000,
      });
      for (const af of addrFeats) {
        const a = af.attributes;
        if (!a.tmk || !a.geocodeadd) continue;
        const t9 = `1${String(a.tmk).padStart(8, '0')}`;
        if (!addressByTmk.has(t9)) {
          const street = titleCase(String(a.geocodeadd).trim());
          const city = a.city ? titleCase(String(a.city).trim()) : '';
          const zip = a.zip ? String(a.zip).trim() : '';
          addressByTmk.set(t9, {
            street,
            full: [street, city, zip].filter(Boolean).join(', '),
          });
        }
      }
    });
    console.log(`  Matched official street addresses: ${addressByTmk.size}/${uniqueTmks.length}`);
  }

  // Spatial indexes
  const smaPolys = indexPolygons(smaFeatures);
  const uicPolys = indexPolygons(uicFeatures);
  const zoningPolys = indexPolygons(zoningFeatures);
  const dfirmPolys = indexPolygons(dfirmFeatures);
  const ahupuaaPolys = indexPolygons(ahupuaaFeatures);
  const indexedSewers = indexSewerLines(sewerFeatures);

  // Priority blocks & block groups
  const blockMap = new Map();
  for (const b of hcptBlocks) {
    const a = b.attributes;
    if (a.blockbk_id != null) {
      blockMap.set(String(a.blockbk_id), {
        hazardScore: round(a.final_prio, 1),
        finalCat: a.final_cat_,
        finRank: a.fin_rank != null ? Number(a.fin_rank) : null,
      });
    }
  }
  const bgMap = new Map();
  for (const bg of hcptBlockGroups) {
    const a = bg.attributes;
    const bgId = a.blockgp_id ?? a.bg_id ?? a.objectid;
    if (bgId != null) {
      bgMap.set(String(bgId), {
        hazardScore: round(a.final_prio, 1),
        finalCat: a.final_cat_,
        finRank: a.fin_rank != null ? Number(a.fin_rank) : null,
      });
    }
  }

  const localWwtps = allWwtps.filter(
    (w) =>
      w.lon >= bbox[0] - 0.04 &&
      w.lon <= bbox[2] + 0.04 &&
      w.lat >= bbox[1] - 0.04 &&
      w.lat <= bbox[3] + 0.04
  );

  // Merge records
  const cesspools = [];
  const parcelGeoFeatures = [];
  const seenParcelTmk = new Set();

  let uicAboveCount = 0;
  let sfhaCount = 0;
  let sewerWithin150mCount = 0;
  let addressMatchedCount = 0;

  // Use 5-decimal coords (~1.1m) on large regions to keep Cloudflare assets compact & fast
  const parcelCoordDigits = uniqueTmks.length > 4000 ? 5 : 6;

  for (const f of hcptPoints) {
    const a = f.attributes;
    const lon = f.geometry?.x;
    const lat = f.geometry?.y;
    if (lon == null || lat == null) continue;

    const tmk9 = normalizeTmk(a.tmk);
    const block = blockMap.get(String(a.blockbk_id));
    const bg = bgMap.get(String(a.blockgp_id));
    const osds = tmk9.length === 9 ? (osdsByTmk9.get(tmk9) || null) : null;
    const parcelCesspoolCount = tmk9.length === 9 ? (cesspoolsOnTmk.get(tmk9) || 1) : 1;
    const parcel = parcelMap.get(tmk9) || null;
    const addr = addressByTmk.get(tmk9) || null;
    if (addr) addressMatchedCount++;

    const ahuAttr = findContainingPolygon(lon, lat, ahupuaaPolys);
    const ahupuaa = formatAhupuaa(ahuAttr?.ahupuaa);
    const moku = ahuAttr?.moku ? titleCase(String(ahuAttr.moku).trim()) : region.county;
    const town = osds?.townRaw ? formatAhupuaa(osds.townRaw) || titleCase(osds.townRaw) : ahupuaa || region.name;

    let nearestWwtpDistM = Infinity;
    let nearestWwtpName = null;
    for (const w of localWwtps) {
      const d = haversineMeters(lon, lat, w.lon, w.lat);
      if (d < nearestWwtpDistM) {
        nearestWwtpDistM = d;
        nearestWwtpName = w.name;
      }
    }

    const nearestSewer = findNearestSewerMain(lon, lat, indexedSewers, degLonM);
    const nearestSewerMainM = nearestSewer?.distM ?? null;
    const nearestSewerDiameterIn =
      nearestSewer?.attrs?.DIAMETER != null && Number(nearestSewer.attrs.DIAMETER) > 0
        ? Number(nearestSewer.attrs.DIAMETER)
        : null;
    const nearestSewerOwner = nearestSewer?.attrs?.OWNER
      ? String(nearestSewer.attrs.OWNER).trim()
      : null;
    if (nearestSewerMainM != null && nearestSewerMainM <= 150) sewerWithin150mCount++;

    const inSma = Boolean(findContainingPolygon(lon, lat, smaPolys));
    const uicAttr = findContainingPolygon(lon, lat, uicPolys);
    const uicZone = uicAttr?.uic_code ? String(uicAttr.uic_code).trim() : null;
    const aboveUicLine = uicZone === 'Above UIC Line';
    if (aboveUicLine) uicAboveCount++;

    const zoningAttr = findContainingPolygon(lon, lat, zoningPolys);
    const [zCodeField, zDescField] = region.zoningFields;
    const zoningCode = zoningAttr?.[zCodeField] ? String(zoningAttr[zCodeField]).trim() : null;
    const zoningDesc = zoningAttr?.[zDescField] ? String(zoningAttr[zDescField]).trim() : null;

    const dfirmAttr = findContainingPolygon(lon, lat, dfirmPolys);
    const floodZone = dfirmAttr?.fld_zone ? String(dfirmAttr.fld_zone).trim() : null;
    const inSfha =
      dfirmAttr?.sfha_tf === 'T' ||
      (floodZone != null && /^(A|AE|AH|AO|V|VE)$/i.test(floodZone));
    if (inSfha) sfhaCount++;

    const lotAreaSqFt =
      parcel?.lotAreaSqFt ??
      (osds?.osdsAcres ? Math.round(osds.osdsAcres * 43560) : null);

    const tmkFormatted =
      tmk9.length === 9
        ? `${tmk9[0]}-${tmk9[1]}-${tmk9[2]}-${tmk9.slice(3, 6)}:${tmk9.slice(6, 9)}`
        : tmk9 || `UID-${a.objectid}`;

    const priorityLevel = parsePriorityLevel(block, bg, a);
    const prioritySource =
      block?.finRank != null
        ? 'HCPT Census Block'
        : bg?.finRank != null
          ? 'HCPT Block Group'
          : 'HCPT Site Risk';

    const cpId = `CP-${a.objectid}`;

    cesspools.push({
      id: cpId,
      tmk: tmk9,
      tmkFormatted,
      ...(addr ? { streetAddress: addr.street, fullAddress: addr.full } : {}),
      lon: round(lon, 5),
      lat: round(lat, 5),
      town,
      ahupuaa: ahupuaa || town,
      moku,
      blockId: a.blockbk_id != null ? String(a.blockbk_id) : null,
      priorityLevel,
      priorityScore: block?.hazardScore ?? bg?.hazardScore ?? null,
      prioritySource,
      in2017CpZone: Boolean(a.in_2017_cp_zone),
      lotAreaSqFt,
      qpubLink: parcel?.qpubLink || null,
      zoningCode,
      zoningDesc,
      inSma,
      uicZone,
      aboveUicLine,
      floodZone,
      inSfha,
      distCoastM: round(a.dist2_coast_m, 1),
      distStreamM: round(a.dist2_streams_m, 1),
      distWetlandM: round(a.dist2_wetlands_m, 1),
      distMunWellM: round(a.dist2_munwells_m, 1),
      distDomWellM: round(a.dist2_domwells_m, 1),
      depthToWaterM: round(a.dep_to_water_m, 2),
      elevationM: round(a.elevation_m, 1),
      slopeDeg: round(a.slope_deg, 1),
      rainfallIn: round(a.rainfall_in, 1),
      depthToBedrockCm: round(a.nrcs_dtobrock, 1),
      soilSepticRating: a.nrcs_septic_dominant ? String(a.nrcs_septic_dominant).trim() : null,
      ksatRep: round(a.nrcs_ksat_rep, 2),
      floodFreq: a.nrcs_floodfreq ? String(a.nrcs_floodfreq).trim() : null,
      osdsDensityPerAcre: round(a.osds_density_peracre, 2),
      inSlr2030: Boolean(a.inslr2030),
      inSlr2050: Boolean(a.inslr2050),
      inSlr2100: Boolean(a.inslr2100),
      inWellCaptureZone: Boolean(a.in_wellcz_b || a.in_wellcz_c),
      coralRank: round(a.coral_rank, 2),
      reefFishRank: round(a.rfish_rank, 2),
      nearSwimBeach: Boolean(a.swim_beach),
      effluentGpd: osds?.effluentGpd != null ? round(osds.effluentGpd / parcelCesspoolCount, 2) : 600,
      nitrogenKgDay: osds?.nitrogenKgDay != null ? round(osds.nitrogenKgDay / parcelCesspoolCount, 5) : 0.14,
      phosphorusKgDay: osds?.phosphorusKgDay != null ? round(osds.phosphorusKgDay / parcelCesspoolCount, 5) : 0.04,
      effluentSource: osds?.effluentGpd != null ? 'DOH OSDS' : 'Estimated (3-BR residential)',
      nitrogenSource: osds?.nitrogenKgDay != null ? 'DOH OSDS' : 'Estimated (3-BR residential)',
      parcelCesspoolCount,
      osdsJoinMethod: osds ? osds.joinSource : 'unmatched',
      nearestSewerMainM,
      nearestSewerDiameterIn,
      nearestSewerOwner,
      nearestWwtpM: Number.isFinite(nearestWwtpDistM) ? Math.round(nearestWwtpDistM) : null,
      nearestWwtpName,
    });

    if (parcel?.rings && parcel.rings.length > 0 && !seenParcelTmk.has(tmk9)) {
      seenParcelTmk.add(tmk9);
      parcelGeoFeatures.push({
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: parcel.rings.map((r) => roundCoordsRing(r, parcelCoordDigits)),
        },
        properties: { id: cpId, tmk: tmk9 },
      });
    }
  }

  // Sewer Mains GeoJSON (Oʻahu)
  const sewerGeoFeatures = [];
  for (const s of indexedSewers) {
    for (const p of s.paths) {
      if (p.length < 2) continue;
      sewerGeoFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: roundCoordsRing(p, 5) },
        properties: { d: s.attrs.DIAMETER ?? null },
      });
    }
  }

  // Ahupuaʻa GeoJSON
  const ahupuaaGeoFeatures = [];
  for (const ah of ahupuaaPolys) {
    const label = formatAhupuaa(ah.attrs.ahupuaa);
    if (!label) continue;
    ahupuaaGeoFeatures.push({
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: ah.rings.map((r) => roundCoordsRing(r, 5)),
      },
      properties: { ahupuaa: label },
    });
  }

  // Summary counts
  const priorityCounts = { 1: 0, 2: 0, 3: 0 };
  const townCounts = {};
  const ahupuaaCounts = {};
  let lotAreaMatched = 0;
  let osdsMatchedCount = 0;
  let osdsNitrogenMatchedCount = 0;
  let osdsExactMatchCount = 0;
  let osdsUnmatchedCount = 0;
  let totalEffluentGpd = 0;
  let totalNitrogenKgYr = 0;
  const uniqueParcelTmks = new Set();
  const multiParcelTmks = new Set();

  for (const c of cesspools) {
    priorityCounts[c.priorityLevel] = (priorityCounts[c.priorityLevel] || 0) + 1;
    townCounts[c.town] = (townCounts[c.town] || 0) + 1;
    ahupuaaCounts[c.ahupuaa] = (ahupuaaCounts[c.ahupuaa] || 0) + 1;
    if (c.tmk) {
      uniqueParcelTmks.add(c.tmk);
      if ((c.parcelCesspoolCount || 1) > 1) multiParcelTmks.add(c.tmk);
    }
    if (c.lotAreaSqFt != null) lotAreaMatched++;
    if (c.effluentSource === 'DOH OSDS') osdsMatchedCount++;
    if (c.nitrogenSource === 'DOH OSDS') osdsNitrogenMatchedCount++;
    if (c.osdsJoinMethod === 'exact_tmk9' || c.osdsJoinMethod === 'oahu_tmk8_exact') {
      osdsExactMatchCount++;
    } else {
      osdsUnmatchedCount++;
    }
    totalEffluentGpd += c.effluentGpd || 0;
    totalNitrogenKgYr += (c.nitrogenKgDay || 0) * 365;
  }

  const meta = {
    regionId: region.id,
    regionName: region.name,
    shortName: region.shortName,
    subtitle: region.subtitle,
    county: region.county,
    island: region.island,
    bbox,
    center,
    zoom: region.zoom,
    fetchedAt: new Date().toISOString(),
    hasSewerMains: sewerGeoFeatures.length > 0,
    source:
      'Hawaiʻi Statewide GIS (geodata.hawaii.gov) & County GIS — HCPT, OSDS, TMK Parcels, Zoning, DOH UIC, FEMA DFIRM, SMA & Ahupuaʻa',
    totalCesspools: cesspools.length,
    uniqueParcelCount: uniqueParcelTmks.size,
    multiCesspoolParcelCount: multiParcelTmks.size,
    priorityCounts,
    townCounts,
    ahupuaaCounts,
    lotAreaMatched,
    osdsMatchedCount,
    osdsNitrogenMatchedCount,
    osdsExactMatchCount,
    osdsUnmatchedCount,
    addressMatchedCount,
    sewerMainCount: sewerGeoFeatures.length,
    sewerWithin150mCount,
    uicAboveCount,
    sfhaCount,
    totalEffluentGpd: Math.round(totalEffluentGpd),
    totalNitrogenKgYr: Math.round(totalNitrogenKgYr),
  };

  const dataDir = path.resolve('public/data');
  await fs.mkdir(dataDir, { recursive: true });

  const writes = [
    fs.writeFile(
      path.join(dataDir, `${region.id}.json`),
      JSON.stringify({ meta, wwtps: localWwtps, cesspools }),
      'utf8'
    ),
    fs.writeFile(
      path.join(dataDir, `${region.id}-parcels.geojson`),
      JSON.stringify({ type: 'FeatureCollection', features: parcelGeoFeatures }),
      'utf8'
    ),
    fs.writeFile(
      path.join(dataDir, `${region.id}-ahupuaa.geojson`),
      JSON.stringify({ type: 'FeatureCollection', features: ahupuaaGeoFeatures }),
      'utf8'
    ),
  ];

  if (sewerGeoFeatures.length > 0) {
    writes.push(
      fs.writeFile(
        path.join(dataDir, `${region.id}-sewer-mains.geojson`),
        JSON.stringify({ type: 'FeatureCollection', features: sewerGeoFeatures }),
        'utf8'
      )
    );
  }

  await Promise.all(writes);

  console.log(
    `  DONE ${region.name}: ${cesspools.length} cesspools (P1=${priorityCounts[1]}, P2=${priorityCounts[2]}, P3=${priorityCounts[3]}), ${parcelGeoFeatures.length} parcel polys, ${addressMatchedCount} addresses, ${uicAboveCount} above UIC`
  );

  return {
    id: region.id,
    name: region.name,
    shortName: region.shortName,
    subtitle: region.subtitle,
    county: region.county,
    island: region.island,
    bbox,
    center,
    zoom: region.zoom,
    hasSewerMains: sewerGeoFeatures.length > 0,
    totalCesspools: cesspools.length,
    priority1Count: priorityCounts[1],
  };
}

async function run() {
  const arg = process.argv[2] || 'all';
  const keys = arg === 'all' ? Object.keys(REGIONS) : [arg];

  // Clean legacy pilot files when doing a full statewide rebuild
  if (arg === 'all') {
    const dataDir = path.resolve('public/data');
    try {
      const existing = await fs.readdir(dataDir);
      const validPrefixes = new Set(Object.keys(REGIONS));
      for (const file of existing) {
        if (file === 'regions.json') continue;
        const keep = [...validPrefixes].some((pfx) => file.startsWith(pfx));
        if (!keep) {
          await fs.unlink(path.join(dataDir, file));
        }
      }
    } catch {
      // dir doesn't exist yet
    }
  }

  console.log('Fetching statewide Wastewater Treatment Plants...');
  const wwtpFeatures = await queryArcGISAll(INFRA_BASE, 29, {
    where: '1=1',
    outFields: 'objectid,wwtp_name,county,type,owner_type,lat_dd,long_dd',
    returnGeometry: true,
    maxPages: 3,
  });
  const allWwtps = wwtpFeatures
    .map((f) => {
      const a = f.attributes;
      const lon = f.geometry?.x ?? a.long_dd;
      const lat = f.geometry?.y ?? a.lat_dd;
      if (lon == null || lat == null) return null;
      return {
        id: a.objectid,
        name: String(a.wwtp_name || 'Wastewater Facility').trim(),
        county: String(a.county || '').trim(),
        ownerType: String(a.owner_type || 'Unknown').trim(),
        type: String(a.type || '').trim(),
        lon: round(lon, 5),
        lat: round(lat, 5),
      };
    })
    .filter(Boolean);

  const manifestEntries = [];
  for (const key of keys) {
    const region = REGIONS[key];
    if (!region) {
      console.error(`Unknown region: ${key}`);
      process.exit(1);
    }
    const summary = await fetchRegion(region, allWwtps);
    manifestEntries.push(summary);
  }

  const manifestPath = path.resolve('public/data/regions.json');
  let finalList = manifestEntries;
  if (arg !== 'all') {
    try {
      const existing = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      const byId = new Map(existing.map((r) => [r.id, r]));
      for (const m of manifestEntries) byId.set(m.id, m);
      finalList = Object.keys(REGIONS)
        .map((id) => byId.get(id))
        .filter(Boolean);
    } catch {
      // fresh manifest
    }
  }

  await fs.writeFile(manifestPath, JSON.stringify(finalList, null, 2), 'utf8');
  const total = finalList.reduce((s, r) => s + r.totalCesspools, 0);
  console.log(`\n=== STATEWIDE BUILD COMPLETE ===`);
  console.log(`Regions: ${finalList.length} | Total cesspools: ${total.toLocaleString()}`);
}

run().catch((err) => {
  console.error('Statewide GIS fetch failed:', err);
  process.exit(1);
});
