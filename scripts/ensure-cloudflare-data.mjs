#!/usr/bin/env node
/**
 * Safeguard for Cloudflare Workers Builds / Pages:
 * When running inside Cloudflare's CI container (WORKERS_CI or CF_PAGES) on a
 * fresh Git checkout where gitignored GIS datasets haven't been generated yet,
 * automatically run the statewide GIS fetch, sewer enrichment, and API index build
 * before `vite build` so a production deploy can never ship empty `/data/`.
 *
 * Locally and in GitHub Actions PR checks this exits immediately in <1ms.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const isCloudflareBuild = Boolean(process.env.WORKERS_CI || process.env.CF_PAGES);
const hasRegions = fs.existsSync(path.resolve('public/data/regions.json'));
const hasApiIndex = fs.existsSync(path.resolve('public/api-data/overview.json'));

if (isCloudflareBuild && (!hasRegions || !hasApiIndex)) {
  console.log('[ensure-cloudflare-data] Cloudflare build detected with missing GIS assets — generating statewide data & API shards...');
  execSync('npm run fetch-data && npm run enrich-sewers && npm run build-api-index', {
    stdio: 'inherit',
  });
}
