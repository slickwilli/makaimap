# MakaiMap — Hawaiʻi Cesspool Conversion & Cluster Planner

**Live site:** https://makaimap.org  
**90-Second Visual Rundown:** https://makaimap.org/guide/#video-overview  
**Conversion Guide & FAQ:** https://makaimap.org/guide/  
**Open Data API:** https://makaimap.org/api/v1 ([OpenAPI 3.1](https://makaimap.org/api/v1?spec=openapi))  
**Technical White Paper (Draft):** [docs/MakaiMap_Technical_White_Paper.pdf](docs/MakaiMap_Technical_White_Paper.pdf)

> **Independent Civic Tool — Not an Official Government Site:** MakaiMap is a free, non-commercial open-data project built on public Hawaiʻi State and County GIS datasets. It is not affiliated with or endorsed by the State of Hawaiʻi, DOH, HGIA, or any County agency. No ads, no accounts, no contractor referrals, and no tracking of individual parcel lookups. Final wastewater designs always require a site percolation evaluation and stamped plans from a Hawaiʻi-licensed civil engineer reviewed by the Hawaiʻi Department of Health (DOH) Wastewater Branch.

---

## What It Does

Under **Act 125**, roughly 83,000+ unlined cesspools across Hawaiʻi must be upgraded, converted, or connected to municipal sewer by **January 1, 2050**. Existing public maps tell homeowners their hazard priority tier (1–3), leaving residents and local planners on their own to connect lot rules, sewer proximity, financing, and neighborhood-scale solutions.

MakaiMap brings **all 82,141 UH Sea Grant / DOH HCPT mapped cesspools** across Oʻahu, Kauaʻi, Maui, and Hawaiʻi Island into one interactive map and public API:

- **Street Address → TMK Parcel Lookup:** Type any Hawaiʻi street address (or TMK / Ahupuaʻa) to jump directly to a parcel across all 4 major counties.
- **HAR Title 11, Chapter 62 & UIC Screening (`src/engines/feasibility.ts`):** Preliminary site checks for the 10,000 sq ft minimum lot threshold, groundwater separation, DOH Underground Injection Control (UIC) drinking-water aquifer boundary, NRCS soils, 100 ft shoreline/stream setbacks, FEMA DFIRM flood zones, coastal SMA, 2030/2050 sea-level rise, and exact distance to county sewer mains.
- **Real Municipal Sewer Mains & Visual Distance Lines:** Maps official public sewer-main polylines across **Honolulu**, **Maui**, and **Hawaiʻi County** and draws a live measurement line from any selected parcel to the closest street main.
- **2026 County-Aware Financial Aid Estimator (`src/engines/financialAid.ts`):** Matches households against 2026 county AMI tables for the **HGIA Cesspool Conversion Loan Program (Act 204)**, **Kauaʻi County Ordinance 1104 grants (up to $20k)**, **EPA engineering design assistance**, **USDA Section 504 rural loans/grants**, and **DOH CWSRF** community cluster funding.
- **Spatial MST Cluster Optimizer (`src/engines/clusterOptimizer.ts`):** Groups contiguous cesspools into ranked neighborhood cluster projects, estimates street/easement piping via Minimum Spanning Trees (MST), compares Gravity vs. Low-Pressure STEP collection and Sewer Extension vs. Decentralized Cluster Plants, and exports printable briefs, CSVs, and QGIS-ready GeoJSON.
- **Free Edge Open Data API (`worker/index.ts`):** Cloudflare Worker serving `/api/v1/overview`, `/parcel`, `/lookup`, `/nearby`, and `/clusters` in JSON, GeoJSON, and CSV across pre-indexed edge shards.

---

## Public Data Sources

All spatial layers are fetched reproducibly via open ArcGIS REST services:

- **Hawaiʻi Statewide GIS Program** (`geodata.hawaii.gov`):
  - `Infrastructure/MapServer/32, 33, 34` — UH Sea Grant / DOH HCPT Cesspools & Priority Census Blocks / Block Groups
  - `Infrastructure/MapServer/22, 24, 25, 26, 29` — County OSDS (effluent gpd, N/P flux) & Wastewater Treatment Plants
  - `FreshWater/MapServer/17` — DOH Underground Injection Control (UIC) Polygons
  - `ParcelsZoning/MapServer/2, 3, 5, 9, 11, 21, 29, 30, 33` — County TMK Parcel Footprints, County Zoning & Coastal SMA
  - `Hazards/MapServer/4, 5, 8, 14` — FEMA DFIRM Flood Hazard Areas
  - `HistoricCultural/MapServer/1` — Official Ahupuaʻa & Moku Boundaries
- **City & County of Honolulu GIS** (`honolulugis`): Municipal Sewer Mains & DPP Address Points
- **County of Maui GIS** (`MauiCountyGIS`): Sewer Gravity Mains (`WW_Sewer_Gravity_Mains`)
- **County of Hawaiʻi GIS** (`hawaiicountygis`): DEMWWD Public Wastewater Sewer Mains

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Fetch all 11 statewide GIS regions (82,141 cesspools + parcel footprints)
npm run fetch-data

# 3. Enrich Maui & Hawaiʻi County sewer mains + exact parcel-to-sewer contact points
npm run enrich-sewers

# 4. Build pre-indexed edge shards for the /api/v1 Worker API
npm run build-api-index

# 5. Start local dev server
npm run dev
```

### Tests, Typechecks & Deploy

```bash
npm run typecheck:worker   # Strict TypeScript check on Cloudflare Worker
npm run build              # Frontend TypeScript + Vite production bundle
npm test                   # Engine & Worker API integration tests (Vitest)
npm run deploy             # Build & deploy to Cloudflare Workers Static Assets
```

---

## Feedback & Corrections

Spot an outdated sewer line, county grant update, or HAR 11-62 edge case? Open a GitHub Issue or email `feedback@makaimap.org`.

Licensed under the [MIT License](LICENSE).
