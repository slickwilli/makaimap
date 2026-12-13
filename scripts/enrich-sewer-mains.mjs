#!/usr/bin/env node
/**
 * Fetches official public municipal sewer main polylines for Maui County
 * (MauiCountyGIS) and Hawaiʻi County (hawaiicountygis DEMWWD), exports per-region
 * sewer-mains GeoJSONs, and computes exact closest sewer-main contact points
 * [nearestSewerLon, nearestSewerLat] across Oʻahu, Maui, and Hawaiʻi Island.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const MAUI_SEWER_URL =
  'https://services3.arcgis.com/fsrDo0QMPlK9CkZD/arcgis/rest/services/WW_Sewer_Gravity_Mains/FeatureServer/0';
const BI_SEWER_URL =
  'https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services/20261009_DEMWWD_PublicData_view/FeatureServer/3';

const DEG_LAT_M = 111320;

async function queryAllPolylines(layerUrl, outFields, maxPages = 15) {
  const features = [];
  let offset = 0;
  const pageSize = 2000;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields,
      returnGeometry: 'true',
      outSR: '4326',
      f: 'json',
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
      maxAllowableOffset: '0.00004',
    });
    const res = await fetch(`${layerUrl}/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${layerUrl}`);
    const data = await res.json();
    const chunk = data.features || [];
    features.push(...chunk);
    if (!data.exceededTransferLimit && chunk.length < pageSize) break;
    offset += chunk.length;
    if (chunk.length === 0) break;
  }
  return features;
}

function round(n, digits = 5) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function pointToSegmentClosest(lon, lat, x1, y1, x2, y2, degLonM) {
  const px = (lon - x1) * degLonM;
  const py = (lat - y1) * DEG_LAT_M;
  const dx = (x2 - x1) * degLonM;
  const dy = (y2 - y1) * DEG_LAT_M;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  const cx = x1 + t * (x2 - x1);
  const cy = y1 + t * (y2 - y1);
  const distM = Math.hypot((lon - cx) * degLonM, (lat - cy) * DEG_LAT_M);
  return { distM, cx, cy };
}

function indexGeoJsonLines(fc) {
  const indexed = [];
  for (const feat of fc.features || []) {
    if (feat.geometry?.type !== 'LineString') continue;
    const coords = feat.geometry.coordinates;
    if (!coords || coords.length < 2) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of coords) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
    indexed.push({
      coords,
      diameter: feat.properties?.d ?? feat.properties?.diameter ?? null,
      owner: feat.properties?.o ?? feat.properties?.owner ?? null,
      bbox: [minX, minY, maxX, maxY],
    });
  }
  return indexed;
}

function findClosestSewerPoint(lon, lat, indexedLines, degLonM) {
  let bestDistM = Infinity;
  let bestX = null;
  let bestY = null;
  let bestDia = null;
  let bestOwner = null;

  for (const line of indexedLines) {
    const [minX, minY, maxX, maxY] = line.bbox;
    const dxDeg = lon < minX ? minX - lon : lon > maxX ? lon - maxX : 0;
    const dyDeg = lat < minY ? minY - lat : lat > maxY ? lat - maxY : 0;
    if (Math.hypot(dxDeg * degLonM, dyDeg * DEG_LAT_M) >= bestDistM) continue;

    const c = line.coords;
    for (let i = 0; i < c.length - 1; i++) {
      const hit = pointToSegmentClosest(lon, lat, c[i][0], c[i][1], c[i + 1][0], c[i + 1][1], degLonM);
      if (hit.distM < bestDistM) {
        bestDistM = hit.distM;
        bestX = hit.cx;
        bestY = hit.cy;
        bestDia = line.diameter;
        bestOwner = line.owner;
      }
    }
  }

  if (!Number.isFinite(bestDistM)) return null;
  return {
    distM: Math.round(bestDistM),
    lon: round(bestX, 5),
    lat: round(bestY, 5),
    diameter: bestDia != null && Number(bestDia) > 0 ? Number(bestDia) : null,
    owner: bestOwner || null,
  };
}

function esriPolylinesToGeoJson(esriFeatures, bbox) {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const pad = 0.02;
  const out = [];
  for (const f of esriFeatures) {
    const paths = f.geometry?.paths;
    if (!paths) continue;
    const a = f.attributes || {};
    const dia = a.DIAMETER ?? a.diameter ?? null;
    const owner = a.OWNEDBY ?? a.ownedby ?? a.OWNER ?? 'County';
    for (const p of paths) {
      if (p.length < 2) continue;
      // Quick bbox intersection check
      let intersects = false;
      for (const pt of p) {
        if (pt[0] >= minLon - pad && pt[0] <= maxLon + pad && pt[1] >= minLat - pad && pt[1] <= maxLat + pad) {
          intersects = true;
          break;
        }
      }
      if (!intersects) continue;
      out.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: p.map((pt) => [round(pt[0], 5), round(pt[1], 5)]),
        },
        properties: {
          ...(dia != null && Number(dia) > 0 ? { d: Number(dia) } : {}),
          ...(owner ? { o: String(owner) } : {}),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features: out };
}

async function run() {
  const dataDir = path.resolve('public/data');
  const regionsPath = path.join(dataDir, 'regions.json');
  const regions = JSON.parse(await fs.readFile(regionsPath, 'utf8'));

  console.log('1/2 Fetching Maui County Sewer Gravity Mains...');
  const mauiMains = await queryAllPolylines(MAUI_SEWER_URL, 'OBJECTID,DIAMETER,OWNEDBY');
  console.log(`  -> ${mauiMains.length} Maui sewer main features`);

  console.log('2/2 Fetching Hawaiʻi County DEMWWD Sewer Mains...');
  const biMains = await queryAllPolylines(BI_SEWER_URL, 'OBJECTID,ownedby,sewershedsubnetworkname');
  console.log(`  -> ${biMains.length} Hawaiʻi County sewer main features`);

  for (const reg of regions) {
    const sewerFile = path.join(dataDir, `${reg.id}-sewer-mains.geojson`);
    let sewerFc = null;

    if (reg.county === 'Maui') {
      sewerFc = esriPolylinesToGeoJson(mauiMains, reg.bbox);
      if (sewerFc.features.length > 0) {
        await fs.writeFile(sewerFile, JSON.stringify(sewerFc), 'utf8');
      }
    } else if (reg.county === 'Hawaii') {
      sewerFc = esriPolylinesToGeoJson(biMains, reg.bbox);
      if (sewerFc.features.length > 0) {
        await fs.writeFile(sewerFile, JSON.stringify(sewerFc), 'utf8');
      }
    } else if (reg.county === 'Honolulu') {
      try {
        sewerFc = JSON.parse(await fs.readFile(sewerFile, 'utf8'));
      } catch {
        sewerFc = null;
      }
    }

    if (!sewerFc || sewerFc.features.length === 0) continue;

    const regJsonPath = path.join(dataDir, `${reg.id}.json`);
    const dataset = JSON.parse(await fs.readFile(regJsonPath, 'utf8'));
    const indexedLines = indexGeoJsonLines(sewerFc);
    const degLonM = DEG_LAT_M * Math.cos((reg.center[1] * Math.PI) / 180);

    let within150m = 0;
    for (const cp of dataset.cesspools) {
      const hit = findClosestSewerPoint(cp.lon, cp.lat, indexedLines, degLonM);
      if (hit) {
        cp.nearestSewerMainM = hit.distM;
        cp.nearestSewerLon = hit.lon;
        cp.nearestSewerLat = hit.lat;
        if (hit.diameter != null) cp.nearestSewerDiameterIn = hit.diameter;
        if (hit.owner && !cp.nearestSewerOwner) cp.nearestSewerOwner = hit.owner;
        if (hit.distM <= 150) within150m++;
      }
    }

    dataset.meta.hasSewerMains = true;
    dataset.meta.sewerMainCount = sewerFc.features.length;
    dataset.meta.sewerWithin150mCount = within150m;
    reg.hasSewerMains = true;

    await fs.writeFile(regJsonPath, JSON.stringify(dataset), 'utf8');
    console.log(
      `  Enriched ${reg.id}: ${sewerFc.features.length} sewer mains | ${within150m} cesspools within 150m`
    );
  }

  await fs.writeFile(regionsPath, JSON.stringify(regions, null, 2), 'utf8');
  console.log('\n=== Neighbor-Island Sewer Mains & Exact Contact Points Complete ===');
}

run().catch((err) => {
  console.error('Sewer main enrichment failed:', err);
  process.exit(1);
});
