import { evaluateParcelFeasibility } from '../src/engines/feasibility';
import { evaluateFinancialAid } from '../src/engines/financialAid';
import { geocodeHawaiiAddress, haversineMeters } from '../src/engines/geocoder';
import type { CesspoolRecord, HouseholdProfile } from '../src/types/cesspool';

const DISCLAIMER =
  'Independent open-data civic API (makaimap.org). Not affiliated with the State of Hawaiʻi, DOH, HGIA, or County agencies. Derived from public State/County GIS datasets for preliminary planning only.';

const GRID_STEP = 0.05;

const LEGACY_REGION_ALIASES: Record<string, string> = {
  'windward-oahu': 'oahu-windward',
  'kauai-east': 'kauai-east-north',
  'maui-upcountry': 'maui-upcountry-east',
  'kona-hawaii': 'hawaii-kona-kau',
};

interface TmkShardEntry {
  regionId: string;
  regionName: string;
  county: string;
  cesspool: CesspoolRecord;
  cluster: {
    id: string;
    rank: number;
    name: string;
    strategy: string;
    collectionTech: string;
    parcelCount: number;
    priority1Count: number;
    costPerParcelCluster: number;
    costPerParcelIndividual: number;
    savingsPerParcel: number;
    savingsPct: number;
    mstPipeLengthM: number;
    annualNitrogenKgDiverted: number;
    roiScore: number;
    robustnessTier?: string;
    lifecycleSavings3PctUsd?: number;
  } | null;
}

interface GridShardEntry {
  tmk: string;
  tmkFormatted: string;
  regionId: string;
  county: string;
  lon: number;
  lat: number;
  priorityLevel: 1 | 2 | 3;
  ahupuaa: string;
  streetAddress?: string | null;
  lotAreaSqFt: number | null;
  zoningCode: string | null;
  nearestSewerMainM: number | null;
}

interface ClusterFile {
  regionId: string;
  regionName: string;
  county: string;
  config: Record<string, unknown>;
  summary: Record<string, unknown>;
  clusters: Array<{
    id: string;
    rank: number;
    name: string;
    town: string;
    ahupuaa: string;
    strategy: string;
    collectionTech: string;
    parcelCount: number;
    uniqueParcelCount?: number;
    noFeasibleStandaloneCount?: number;
    feasibleStandaloneCount?: number;
    feasibleStandaloneIndividualCost?: number;
    hypotheticalInfeasibleAtuCost?: number;
    priority1Count: number;
    priority2Count: number;
    priority3Count: number;
    tightLotsUnlocked: number;
    slrExposedCount: number;
    smaParcelCount: number;
    uicAboveCount: number;
    sfhaCount: number;
    centroid: [number, number];
    hull: [number, number][];
    mstPipeLengthM: number;
    maxMstEdgeM?: number;
    avgDistCoastM: number;
    minNearestSewerMainM: number | null;
    nearestSewerDiameterIn: number | null;
    elevationRangeM: number;
    individualTotalCost: number;
    clusterTotalCost: number;
    costBreakdown?: {
      collectionPipeCost: number;
      hookupsCost: number;
      trunkExtensionCost: number;
      treatmentOrTieInFixedCost: number;
      smaAllowanceCost: number;
      engineeringMultiplier: number;
    };
    costPerParcelCluster: number;
    costPerParcelIndividual: number;
    totalSavings: number;
    savingsPerParcel: number;
    savingsPct: number;
    lifecycleSavings3PctUsd?: number;
    robustnessTier?:
      | 'saves_severe_stress'
      | 'saves_moderate_stress'
      | 'saves_base_only'
      | 'does_not_save_base';
    savingScenarioIds?: string[];
    totalEffluentGpd: number;
    annualNitrogenKgDiverted: number;
    costPerKgNitrogen10Yr: number;
    roiScore: number;
    rationale: string[];
  }>;
}

function corsHeaders(extra: Record<string, string> = {}): Headers {
  const h = new Headers({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-MakaiMap-Notice': 'Independent civic open-data API; not an official government service',
    ...extra,
  });
  return h;
}

function jsonResponse(body: unknown, status = 200, cacheMaxAge = 3600): Response {
  const headers = corsHeaders({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control':
      status === 200
        ? `public, max-age=${cacheMaxAge}, stale-while-revalidate=86400`
        : 'no-store',
  });
  return new Response(JSON.stringify(body, null, 2), { status, headers });
}

function errorResponse(status: number, code: string, message: string, hint?: string): Response {
  return jsonResponse({ error: { code, message, ...(hint ? { hint } : {}) }, disclaimer: DISCLAIMER }, status, 0);
}

async function fetchAssetJson<T>(env: Env, origin: string, assetPath: string): Promise<T | null> {
  const res = await env.ASSETS.fetch(new URL(assetPath, origin));
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('json')) return null;
  return (await res.json()) as T;
}

function parseHouseholdParams(url: URL): HouseholdProfile | null {
  const incomeRaw = url.searchParams.get('income');
  const sizeRaw = url.searchParams.get('householdSize');
  if (!incomeRaw && !sizeRaw) return null;

  const annualIncome = incomeRaw ? Number(incomeRaw) : 115000;
  const householdSize = sizeRaw ? Number(sizeRaw) : 3;
  if (!Number.isFinite(annualIncome) || annualIncome < 0 || !Number.isFinite(householdSize) || householdSize < 1) {
    return null;
  }

  return {
    householdSize: Math.max(1, Math.min(8, Math.round(householdSize))),
    annualIncome: Math.round(annualIncome),
    isPrimaryResidence: url.searchParams.get('primary') !== 'false',
    isSenior62Plus: url.searchParams.get('senior') === 'true',
    isRuralEligible: url.searchParams.get('rural') !== 'false',
  };
}

async function lookupTmkEntry(env: Env, origin: string, rawTmk: string): Promise<TmkShardEntry | null> {
  const digits = rawTmk.replace(/\D/g, '').slice(0, 9);
  if (digits.length !== 9) return null;
  const shard = await fetchAssetJson<Record<string, TmkShardEntry>>(
    env,
    origin,
    `/api-data/tmk/${digits.slice(0, 5)}.json`
  );
  return shard?.[digits] ?? null;
}

function enrichParcelEntry(entry: TmkShardEntry, household: HouseholdProfile | null, origin: string) {
  const feasibility = evaluateParcelFeasibility(entry.cesspool);
  const profile: HouseholdProfile = household ?? {
    householdSize: 3,
    annualIncome: 115000,
    isPrimaryResidence: true,
    isSenior62Plus: false,
    isRuralEligible: true,
  };
  const financialAid = evaluateFinancialAid(
    entry.cesspool,
    profile,
    feasibility.recommendedIndividual.costMid,
    Boolean(entry.cluster),
    entry.county
  );

  return {
    regionId: entry.regionId,
    regionName: entry.regionName,
    county: entry.county,
    mapUrl: `${origin}/?region=${encodeURIComponent(entry.regionId)}&tmk=${entry.cesspool.tmk}`,
    parcel: entry.cesspool,
    feasibility,
    financialAid: {
      assumptions: household ? 'custom_query_params' : 'default_3person_115k_primary_residence',
      ...financialAid,
    },
    neighborCluster: entry.cluster,
    disclaimer: DISCLAIMER,
  };
}

async function queryGridNearby(
  env: Env,
  origin: string,
  lat: number,
  lon: number,
  radiusMeters: number
): Promise<Array<GridShardEntry & { distanceMeters: number }>> {
  const latDelta = radiusMeters / 111320;
  const lonDelta = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));

  const minGy = Math.floor((lat - latDelta) / GRID_STEP);
  const maxGy = Math.floor((lat + latDelta) / GRID_STEP);
  const minGx = Math.floor((lon - lonDelta) / GRID_STEP);
  const maxGx = Math.floor((lon + lonDelta) / GRID_STEP);

  const cellPaths: string[] = [];
  for (let gy = minGy; gy <= maxGy; gy++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      cellPaths.push(`/api-data/grid/${gy}_${gx}.json`);
    }
  }

  const buckets = await Promise.all(
    cellPaths.map((p) => fetchAssetJson<GridShardEntry[]>(env, origin, p))
  );

  const hits: Array<GridShardEntry & { distanceMeters: number }> = [];
  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const item of bucket) {
      const d = haversineMeters(lon, lat, item.lon, item.lat);
      if (d <= radiusMeters) {
        hits.push({ ...item, distanceMeters: Math.round(d) });
      }
    }
  }

  hits.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return hits;
}

function buildOpenApiSpec(origin: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'MakaiMap Hawaiʻi Cesspool Open Data API',
      version: '1.0.0',
      description: `${DISCLAIMER} Covers all 82,141 UH Sea Grant / DOH HCPT mapped cesspools across Oʻahu, Kauaʻi, Maui, and Hawaiʻi Island with HAR 11-62 parcel feasibility, 2026 county-aware financial aid matching, street-address geocoding, and MST neighborhood cluster zones.`,
      contact: { email: 'feedback@makaimap.org', url: origin },
    },
    servers: [{ url: `${origin}/api/v1`, description: 'Cloudflare Workers Edge (Production)' }],
    paths: {
      '/overview': {
        get: {
          summary: 'Statewide, county, region, and Ahupuaʻa summary statistics',
          responses: { '200': { description: 'Statewide rollups for all 82,141 cesspools' } },
        },
      },
      '/parcel': {
        get: {
          summary: 'Look up a cesspool parcel by 9-digit TMK with HAR 11-62 feasibility & 2026 aid',
          parameters: [
            { name: 'tmk', in: 'query', required: true, schema: { type: 'string' }, example: '141016018' },
            { name: 'income', in: 'query', schema: { type: 'integer' }, example: 115000 },
            { name: 'householdSize', in: 'query', schema: { type: 'integer' }, example: 3 },
            { name: 'primary', in: 'query', schema: { type: 'boolean' }, example: true },
            { name: 'senior', in: 'query', schema: { type: 'boolean' }, example: false },
          ],
          responses: { '200': { description: 'Enriched parcel record + HAR 11-62 + 2026 aid + cluster match' } },
        },
      },
      '/lookup': {
        get: {
          summary: 'Convert a Hawaiʻi street address into a cesspool TMK feasibility report',
          parameters: [
            { name: 'address', in: 'query', required: true, schema: { type: 'string' }, example: '41-738 Kalanianaole Hwy, Waimanalo' },
            { name: 'income', in: 'query', schema: { type: 'integer' } },
            { name: 'householdSize', in: 'query', schema: { type: 'integer' } },
          ],
          responses: { '200': { description: 'Geocoded address + matched parcel report or nearest mapped cesspool' } },
        },
      },
      '/nearby': {
        get: {
          summary: 'Find mapped cesspools within a radius (meters) of a lat/lon coordinate',
          parameters: [
            { name: 'lat', in: 'query', required: true, schema: { type: 'number' }, example: 21.335 },
            { name: 'lon', in: 'query', required: true, schema: { type: 'number' }, example: -157.695 },
            { name: 'radius', in: 'query', schema: { type: 'integer', default: 500, maximum: 5000 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 } },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'geojson'] } },
          ],
          responses: { '200': { description: 'Nearby cesspools sorted by distance' } },
        },
      },
      '/clusters': {
        get: {
          summary: 'List ranked neighborhood cluster wastewater zones for a region',
          parameters: [
            { name: 'region', in: 'query', required: true, schema: { type: 'string' }, example: 'oahu-windward' },
            { name: 'ahupuaa', in: 'query', schema: { type: 'string' } },
            { name: 'strategy', in: 'query', schema: { type: 'string', enum: ['sewer_extension', 'decentralized_cluster'] } },
            {
              name: 'robustness',
              in: 'query',
              description: 'Filter by cost-sensitivity robustness tier',
              schema: {
                type: 'string',
                enum: [
                  'saves_severe_stress',
                  'saves_moderate_stress',
                  'saves_base_only',
                  'does_not_save_base',
                ],
              },
            },
            { name: 'minParcels', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 250 } },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'geojson', 'csv'] } },
          ],
          responses: {
            '200': {
              description:
                'Ranked neighborhood cluster zones with MST pipe lengths, component costBreakdown, 30-yr lifecycleSavings3PctUsd, robustnessTier, savingScenarioIds, and ROI metrics',
            },
          },
        },
      },
    },
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    // Only intercept /api routes; everything else goes directly to Static Assets SPA
    if (pathname !== '/api' && !pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return errorResponse(405, 'method_not_allowed', 'Only GET, HEAD, and OPTIONS are supported.');
    }

    const origin = url.origin;

    try {
      // Redirect /api -> /api/v1
      if (pathname === '/api') {
        return Response.redirect(`${origin}/api/v1`, 302);
      }

      // 1. GET /api/v1 — Self-documenting API index (or ?spec=openapi)
      if (pathname === '/api/v1') {
        if (url.searchParams.get('spec') === 'openapi') {
          return jsonResponse(buildOpenApiSpec(origin), 200, 3600);
        }
        return jsonResponse({
          name: 'MakaiMap Hawaiʻi Cesspool Open Data API',
          version: 'v1',
          coverage: '82,141 mapped cesspools across 11 regions in all 4 major Hawaiʻi counties',
          openApiUrl: `${origin}/api/v1?spec=openapi`,
          disclaimer: DISCLAIMER,
          endpoints: {
            overview: `${origin}/api/v1/overview`,
            parcelByTmk: `${origin}/api/v1/parcel?tmk=141016018&income=115000&householdSize=3`,
            lookupByAddress: `${origin}/api/v1/lookup?address=41-738+Kalanianaole+Hwy,+Waimanalo`,
            nearbyRadius: `${origin}/api/v1/nearby?lat=21.335&lon=-157.695&radius=500&format=json`,
            regionClusters: `${origin}/api/v1/clusters?region=oahu-windward&limit=20&format=json`,
          },
          formats: ['json', 'geojson (nearby, clusters)', 'csv (clusters)'],
        });
      }

      // 2. GET /api/v1/overview
      if (pathname === '/api/v1/overview') {
        const overview = await fetchAssetJson<Record<string, unknown>>(env, origin, '/api-data/overview.json');
        if (!overview) {
          return errorResponse(503, 'index_unavailable', 'Overview index is not yet available.');
        }
        return jsonResponse(overview, 200, 3600);
      }

      // 3. GET /api/v1/parcel?tmk=...
      if (pathname === '/api/v1/parcel') {
        const rawTmk = url.searchParams.get('tmk');
        if (!rawTmk) {
          return errorResponse(
            400,
            'missing_tmk',
            'Query parameter "tmk" is required (9-digit TMK, formatted or plain).',
            `Example: ${origin}/api/v1/parcel?tmk=141016018`
          );
        }
        const digits = rawTmk.replace(/\D/g, '');
        if (digits.length !== 9) {
          return errorResponse(
            400,
            'invalid_tmk',
            `Expected a 9-digit Hawaiʻi TMK (got "${rawTmk}").`,
            'Format: Division-Zone-Section-Plat:Parcel, e.g. 1-4-1-016:018 or 141016018.'
          );
        }

        const entry = await lookupTmkEntry(env, origin, digits);
        if (!entry) {
          return errorResponse(
            404,
            'parcel_not_found',
            `No cesspool found for TMK ${digits} in the State HCPT dataset.`,
            'This property may already be connected to municipal sewer or a permitted septic system.'
          );
        }

        const household = parseHouseholdParams(url);
        return jsonResponse(enrichParcelEntry(entry, household, origin), 200, 3600);
      }

      // 4. GET /api/v1/lookup?address=...
      if (pathname === '/api/v1/lookup') {
        const address = url.searchParams.get('address')?.trim();
        if (!address || address.length < 4) {
          return errorResponse(
            400,
            'missing_address',
            'Query parameter "address" is required.',
            `Example: ${origin}/api/v1/lookup?address=41-738+Kalanianaole+Hwy,+Waimanalo`
          );
        }

        const geo = await geocodeHawaiiAddress(address);
        if (!geo) {
          return errorResponse(
            404,
            'address_not_found',
            `Could not geocode Hawaiʻi street address "${address}".`,
            'Try including the town or ZIP code.'
          );
        }

        const nearby = await queryGridNearby(env, origin, geo.lat, geo.lon, 500);
        const closest = nearby[0] ?? null;

        if (closest && closest.distanceMeters <= 60) {
          const entry = await lookupTmkEntry(env, origin, closest.tmk);
          if (entry) {
            const household = parseHouseholdParams(url);
            return jsonResponse(
              {
                query: address,
                geocoded: geo,
                cesspoolMapped: true,
                matchDistanceMeters: closest.distanceMeters,
                ...enrichParcelEntry(entry, household, origin),
              },
              200,
              1800
            );
          }
        }

        return jsonResponse(
          {
            query: address,
            geocoded: geo,
            cesspoolMapped: false,
            note: 'No cesspool is mapped within 60 m of this address in the State HCPT dataset (parcel may already be sewered or permitted septic).',
            nearestMappedCesspool: closest
              ? {
                  ...closest,
                  parcelApiUrl: `${origin}/api/v1/parcel?tmk=${closest.tmk}`,
                  mapUrl: `${origin}/?region=${encodeURIComponent(closest.regionId)}&tmk=${closest.tmk}`,
                }
              : null,
            disclaimer: DISCLAIMER,
          },
          200,
          1800
        );
      }

      // 5. GET /api/v1/nearby?lat=...&lon=...&radius=500&limit=50
      if (pathname === '/api/v1/nearby') {
        const lat = Number(url.searchParams.get('lat'));
        const lon = Number(url.searchParams.get('lon'));
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 18.5 || lat > 22.6 || lon < -161 || lon > -154.5) {
          return errorResponse(
            400,
            'invalid_coordinates',
            'Valid Hawaiʻi "lat" and "lon" query parameters are required.',
            `Example: ${origin}/api/v1/nearby?lat=21.335&lon=-157.695&radius=500`
          );
        }

        const radius = Math.max(25, Math.min(5000, Number(url.searchParams.get('radius') || 500) || 500));
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 50) || 50));
        const format = (url.searchParams.get('format') || 'json').toLowerCase();

        const hits = (await queryGridNearby(env, origin, lat, lon, radius)).slice(0, limit);

        if (format === 'geojson') {
          return jsonResponse(
            {
              type: 'FeatureCollection',
              metadata: { lat, lon, radiusMeters: radius, count: hits.length, disclaimer: DISCLAIMER },
              features: hits.map((h) => ({
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [h.lon, h.lat] },
                properties: {
                  ...h,
                  parcelApiUrl: `${origin}/api/v1/parcel?tmk=${h.tmk}`,
                },
              })),
            },
            200,
            1800
          );
        }

        return jsonResponse(
          {
            query: { lat, lon, radiusMeters: radius, limit },
            count: hits.length,
            results: hits.map((h) => ({
              ...h,
              parcelApiUrl: `${origin}/api/v1/parcel?tmk=${h.tmk}`,
              mapUrl: `${origin}/?region=${encodeURIComponent(h.regionId)}&tmk=${h.tmk}`,
            })),
            disclaimer: DISCLAIMER,
          },
          200,
          1800
        );
      }

      // 6. GET /api/v1/clusters?region=...
      if (pathname === '/api/v1/clusters') {
        const rawRegion = url.searchParams.get('region') || 'oahu-windward';
        const regionId = LEGACY_REGION_ALIASES[rawRegion] ?? rawRegion;
        const clusterFile = await fetchAssetJson<ClusterFile>(
          env,
          origin,
          `/api-data/clusters/${encodeURIComponent(regionId)}.json`
        );
        if (!clusterFile) {
          return errorResponse(
            404,
            'region_not_found',
            `Unknown region "${rawRegion}".`,
            `Check available region IDs at ${origin}/api/v1/overview`
          );
        }

        const ahupuaaFilter = url.searchParams.get('ahupuaa')?.trim().toLowerCase();
        const strategyFilter = url.searchParams.get('strategy')?.trim();
        const robustnessFilter = url.searchParams.get('robustness')?.trim();
        const minParcels = Number(url.searchParams.get('minParcels') || 0) || 0;
        const limit = Math.max(1, Math.min(250, Number(url.searchParams.get('limit') || 50) || 50));
        const format = (url.searchParams.get('format') || 'json').toLowerCase();

        const filtered = clusterFile.clusters
          .filter((cl) => {
            if (ahupuaaFilter && !cl.ahupuaa.toLowerCase().includes(ahupuaaFilter)) return false;
            if (strategyFilter && cl.strategy !== strategyFilter) return false;
            if (robustnessFilter && cl.robustnessTier !== robustnessFilter) return false;
            if (cl.parcelCount < minParcels) return false;
            return true;
          })
          .slice(0, limit);

        if (format === 'csv') {
          const header = [
            'id', 'rank', 'name', 'ahupuaa', 'strategy', 'collection_tech',
            'robustness_tier', 'parcel_count', 'unique_parcel_count', 'no_feasible_standalone_count',
            'priority1_count', 'tight_lots_unlocked', 'mst_pipe_m', 'max_mst_edge_m',
            'nearest_sewer_main_m', 'cost_per_parcel_cluster', 'cost_per_parcel_individual',
            'savings_pct', 'lifecycle_savings_3pct_usd', 'annual_nitrogen_kg_diverted', 'cost_per_kg_n_10yr', 'roi_score',
          ].join(',');
          const rows = filtered.map((c) =>
            [
              c.id, c.rank, `"${c.name}"`, `"${c.ahupuaa}"`, c.strategy, c.collectionTech,
              c.robustnessTier ?? '', c.parcelCount, c.uniqueParcelCount ?? '', c.noFeasibleStandaloneCount ?? '',
              c.priority1Count, c.tightLotsUnlocked, c.mstPipeLengthM, c.maxMstEdgeM ?? '',
              c.minNearestSewerMainM ?? '', c.costPerParcelCluster, c.costPerParcelIndividual,
              c.savingsPct, c.lifecycleSavings3PctUsd ?? '', c.annualNitrogenKgDiverted, c.costPerKgNitrogen10Yr, c.roiScore,
            ].join(',')
          );
          return new Response([header, ...rows].join('\n'), {
            status: 200,
            headers: corsHeaders({
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="makaimap-${regionId}-clusters.csv"`,
              'Cache-Control': 'public, max-age=3600',
            }),
          });
        }

        if (format === 'geojson') {
          return jsonResponse(
            {
              type: 'FeatureCollection',
              metadata: {
                regionId: clusterFile.regionId,
                regionName: clusterFile.regionName,
                count: filtered.length,
                disclaimer: DISCLAIMER,
              },
              features: filtered.map((c) => {
                const { hull, ...props } = c;
                return {
                  type: 'Feature',
                  geometry: { type: 'Polygon', coordinates: [hull] },
                  properties: {
                    ...props,
                    mapUrl: `${origin}/?region=${encodeURIComponent(clusterFile.regionId)}&mode=planner&cluster=${c.id}`,
                  },
                };
              }),
            },
            200,
            3600
          );
        }

        return jsonResponse(
          {
            regionId: clusterFile.regionId,
            regionName: clusterFile.regionName,
            county: clusterFile.county,
            config: clusterFile.config,
            summary: clusterFile.summary,
            returnedCount: filtered.length,
            clusters: filtered.map((c) => ({
              ...c,
              mapUrl: `${origin}/?region=${encodeURIComponent(clusterFile.regionId)}&mode=planner&cluster=${c.id}`,
            })),
            disclaimer: DISCLAIMER,
          },
          200,
          3600
        );
      }

      return errorResponse(
        404,
        'endpoint_not_found',
        `Unknown API route "${pathname}".`,
        `See available endpoints at ${origin}/api/v1`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error';
      console.error(JSON.stringify({ level: 'error', path: pathname, error: msg }));
      return errorResponse(500, 'internal_error', 'An unexpected error occurred processing this API request.');
    }
  },
} satisfies ExportedHandler<Env>;
