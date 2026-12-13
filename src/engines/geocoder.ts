import type { CesspoolRecord, RegionManifestEntry } from '../types/cesspool';

export interface GeocodeResult {
  matchedAddress: string;
  lon: number;
  lat: number;
  score: number;
  city: string;
}

const HAWAII_SEARCH_EXTENT = '-160.35,18.85,-154.70,22.30';

/**
 * Forward-geocodes a Hawaiʻi street address into WGS84 coordinates using Esri's
 * public ArcGIS World Geocoder (zero API key for interactive lookup).
 */
export async function geocodeHawaiiAddress(query: string): Promise<GeocodeResult | null> {
  const cleaned = query.trim();
  if (!cleaned) return null;
  const withState = /\b(hi|hawaii|hawaiʻi)\b/i.test(cleaned) ? cleaned : `${cleaned}, Hawaii`;

  const params = new URLSearchParams({
    SingleLine: withState,
    searchExtent: HAWAII_SEARCH_EXTENT,
    countryCode: 'USA',
    locationType: 'rooftop',
    maxLocations: '3',
    outFields: 'Match_addr,City,Subregion',
    f: 'json',
  });

  const res = await fetch(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{
      address?: string;
      score: number;
      location?: { x: number; y: number };
      attributes?: { Match_addr?: string; City?: string };
    }>;
  };
  const best = (data.candidates || [])[0];
  if (!best || !best.location || best.score < 65) return null;

  return {
    matchedAddress: best.attributes?.Match_addr || best.address || cleaned,
    lon: best.location.x,
    lat: best.location.y,
    score: best.score,
    city: best.attributes?.City || '',
  };
}

/**
 * Reverse-geocodes a parcel coordinate (used on Neighbor Islands where pre-joined
 * DPP address points aren't bundled) into a human-readable street address.
 */
const reverseCache = new Map<string, string | null>();

export async function reverseGeocodeHawaii(lon: number, lat: number): Promise<string | null> {
  const key = `${lon.toFixed(5)},${lat.toFixed(5)}`;
  if (reverseCache.has(key)) return reverseCache.get(key) ?? null;

  try {
    const params = new URLSearchParams({
      location: `${lon},${lat}`,
      outSR: '4326',
      f: 'json',
    });
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?${params.toString()}`
    );
    if (!res.ok) {
      reverseCache.set(key, null);
      return null;
    }
    const data = (await res.json()) as {
      address?: { Match_addr?: string; Address?: string };
    };
    const addr = data?.address?.Match_addr || data?.address?.Address || null;
    reverseCache.set(key, addr);
    return addr;
  } catch {
    reverseCache.set(key, null);
    return null;
  }
}

export function haversineMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findRegionForCoordinate(
  lon: number,
  lat: number,
  regions: RegionManifestEntry[]
): RegionManifestEntry | null {
  // Check all regions whose bbox contains (lon, lat); if multiple overlap near a district border,
  // pick the one whose center is closest to the address.
  const inside = regions.filter((r) => {
    const [minLon, minLat, maxLon, maxLat] = r.bbox;
    return lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
  });

  if (inside.length === 1) return inside[0];
  if (inside.length > 1) {
    return inside.slice().sort((a, b) => {
      const da = haversineMeters(lon, lat, a.center[0], a.center[1]);
      const db = haversineMeters(lon, lat, b.center[0], b.center[1]);
      return da - db;
    })[0];
  }

  // Fallback: if address is just outside a coastal/urban fringe bbox (within 10 km), match nearest region
  let nearest: RegionManifestEntry | null = null;
  let bestDist = Infinity;
  for (const r of regions) {
    const [minLon, minLat, maxLon, maxLat] = r.bbox;
    const clampedLon = Math.max(minLon, Math.min(maxLon, lon));
    const clampedLat = Math.max(minLat, Math.min(maxLat, lat));
    const d = haversineMeters(lon, lat, clampedLon, clampedLat);
    if (d < bestDist) {
      bestDist = d;
      nearest = r;
    }
  }
  return bestDist <= 10000 ? nearest : null;
}

export function findNearestCesspool(
  lon: number,
  lat: number,
  cesspools: CesspoolRecord[]
): { cesspool: CesspoolRecord; distanceM: number } | null {
  let best: CesspoolRecord | null = null;
  let bestDist = Infinity;
  for (const cp of cesspools) {
    const d = haversineMeters(lon, lat, cp.lon, cp.lat);
    if (d < bestDist) {
      bestDist = d;
      best = cp;
    }
  }
  return best ? { cesspool: best, distanceM: Math.round(bestDist) } : null;
}
