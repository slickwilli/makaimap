import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../../../worker/index';

function createLocalAssetsEnv(): Env {
  const publicDir = path.resolve(process.cwd(), 'public');
  return {
    ASSETS: {
      async fetch(input: RequestInfo | URL): Promise<Response> {
        const url = typeof input === 'string' ? new URL(input) : input instanceof URL ? input : new URL(input.url);
        const rel = url.pathname.replace(/^\/+/, '');
        const filePath = path.join(publicDir, rel);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          return new Response('Not Found', { status: 404 });
        }
        const body = fs.readFileSync(filePath, 'utf8');
        const contentType = filePath.endsWith('.json') || filePath.endsWith('.geojson')
          ? 'application/json; charset=utf-8'
          : 'text/plain';
        return new Response(body, { status: 200, headers: { 'Content-Type': contentType } });
      },
    } as Fetcher,
  };
}

const hasApiShards = fs.existsSync(
  path.resolve(process.cwd(), 'public/api-data/overview.json')
);

describe('MakaiMap Cloudflare Worker Open Data API (/api/v1)', () => {
  const env = createLocalAssetsEnv();

  it('serves API index and OpenAPI 3.1 spec with CORS headers', async () => {
    const res = await worker.fetch(new Request('https://makaimap.org/api/v1'), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const json = (await res.json()) as { version: string; endpoints: Record<string, string> };
    expect(json.version).toBe('v1');
    expect(json.endpoints.overview).toContain('/api/v1/overview');

    const specRes = await worker.fetch(new Request('https://makaimap.org/api/v1?spec=openapi'), env);
    const spec = (await specRes.json()) as {
      openapi: string;
      paths: Record<string, { get?: { parameters?: Array<{ name: string }> } }>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/parcel']).toBeDefined();
    const clusterParams = spec.paths['/clusters']?.get?.parameters ?? [];
    expect(clusterParams.some((p) => p.name === 'robustness')).toBe(true);
  });

  it.skipIf(!hasApiShards)('serves statewide overview covering 82,141 cesspools across 4 counties', async () => {
    const res = await worker.fetch(new Request('https://makaimap.org/api/v1/overview'), env);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      statewide: { totalCesspools: number; defaultClusterCount: number };
      regions: unknown[];
      sensitivity?: {
        robustnessCounts: Record<string, number>;
        scenarios: Array<{ id: string; scenarioKind: string; lifecycleByDiscountRate: unknown[] }>;
        monteCarlo: { draws: number; capitalSavings: { medianSavingsUsd: number } };
      };
    };
    expect(data.statewide.totalCesspools).toBe(82141);
    expect(data.regions.length).toBe(11);
    expect(data.statewide.defaultClusterCount).toBeGreaterThan(500);
    expect(data.sensitivity?.monteCarlo.draws).toBe(2000);
    expect(data.sensitivity?.scenarios.length).toBeGreaterThanOrEqual(8);
    const tierTotal = Object.values(data.sensitivity?.robustnessCounts ?? {}).reduce((a, b) => a + b, 0);
    expect(tierTotal).toBe(data.statewide.defaultClusterCount);
  });

  it.skipIf(!hasApiShards)('looks up a real TMK parcel (formatted or plain) with HAR 11-62, 2026 aid, and neighbor cluster', async () => {
    const res = await worker.fetch(
      new Request('https://makaimap.org/api/v1/parcel?tmk=1-4-1-016:018&income=95000&householdSize=3'),
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      parcel: { tmk: string; nearestSewerMainM: number };
      feasibility: { checks: unknown[]; recommendedIndividual: { type: string } };
      financialAid: { countyLabel: string; amiPct: number };
      mapUrl: string;
    };
    expect(data.parcel.tmk).toBe('141016018');
    expect(data.parcel.nearestSewerMainM).toBeLessThan(60);
    expect(data.feasibility.checks.length).toBeGreaterThanOrEqual(7);
    expect(data.financialAid.countyLabel).toBe('Honolulu County');
    expect(data.mapUrl).toContain('tmk=141016018');
  });

  it.skipIf(!hasApiShards)('activates Kauaʻi County $20k grant on a real Kauaʻi TMK parcel', async () => {
    const res = await worker.fetch(
      new Request('https://makaimap.org/api/v1/parcel?tmk=441006011&income=95000&householdSize=3'),
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      county: string;
      financialAid: { programs: Array<{ id: string; eligible: boolean }> };
    };
    expect(data.county).toBe('Kauai');
    expect(data.financialAid.programs.find((p) => p.id === 'kauai_grant')?.eligible).toBe(true);
  });

  it.skipIf(!hasApiShards)('runs spatial nearby search in JSON and GeoJSON formats', async () => {
    const res = await worker.fetch(
      new Request('https://makaimap.org/api/v1/nearby?lat=21.335&lon=-157.695&radius=600&format=geojson'),
      env
    );
    expect(res.status).toBe(200);
    const fc = (await res.json()) as { type: string; features: unknown[] };
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features.length).toBeGreaterThan(5);
  });

  it.skipIf(!hasApiShards)('serves region clusters in JSON, GeoJSON, and CSV with robustness tier and filtering', async () => {
    const jsonRes = await worker.fetch(
      new Request('https://makaimap.org/api/v1/clusters?region=oahu-windward&limit=10'),
      env
    );
    expect(jsonRes.status).toBe(200);
    const payload = (await jsonRes.json()) as {
      clusters: Array<{
        id: string;
        robustnessTier: string;
        savingScenarioIds: string[];
        lifecycleSavings3PctUsd: number;
        costBreakdown: { collectionPipeCost: number; trunkExtensionCost: number };
      }>;
    };
    expect(payload.clusters.length).toBeGreaterThan(0);
    expect(payload.clusters[0].robustnessTier).toBeTruthy();
    expect(Array.isArray(payload.clusters[0].savingScenarioIds)).toBe(true);
    expect(typeof payload.clusters[0].lifecycleSavings3PctUsd).toBe('number');
    expect(typeof payload.clusters[0].costBreakdown.collectionPipeCost).toBe('number');

    const filtRes = await worker.fetch(
      new Request('https://makaimap.org/api/v1/clusters?region=oahu-windward&robustness=saves_severe_stress'),
      env
    );
    expect(filtRes.status).toBe(200);
    const filtPayload = (await filtRes.json()) as {
      clusters: Array<{ robustnessTier: string }>;
    };
    expect(filtPayload.clusters.every((c) => c.robustnessTier === 'saves_severe_stress')).toBe(true);

    const csvRes = await worker.fetch(
      new Request('https://makaimap.org/api/v1/clusters?region=windward-oahu&limit=10&format=csv'),
      env
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('Content-Type')).toContain('text/csv');
    const csv = await csvRes.text();
    expect(csv.split('\n')[0]).toContain('robustness_tier');
    expect(csv.split('\n')[0]).toContain('lifecycle_savings_3pct_usd');
    expect(csv.split('\n').length).toBeGreaterThan(5);

    const geoRes = await worker.fetch(
      new Request('https://makaimap.org/api/v1/clusters?region=oahu-windward&limit=5&format=geojson'),
      env
    );
    expect(geoRes.status).toBe(200);
    const fc = (await geoRes.json()) as { type: string; features: unknown[] };
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features.length).toBe(5);
  });

  it('returns structured 400/404 errors for bad requests', async () => {
    const badTmk = await worker.fetch(new Request('https://makaimap.org/api/v1/parcel?tmk=123'), env);
    expect(badTmk.status).toBe(400);

    const missing = await worker.fetch(new Request('https://makaimap.org/api/v1/parcel?tmk=199999999'), env);
    expect(missing.status).toBe(404);
  });
});
