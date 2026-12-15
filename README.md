# MakaiMap — Hawaiʻi Cesspool Conversion & Cluster Planner

**Live site:** https://makaimap.org  
**2-Minute Visual Rundown:** https://makaimap.org/guide/#video-overview  
**Conversion Guide & FAQ:** https://makaimap.org/guide/  
**Open Data API:** https://makaimap.org/api/v1 ([OpenAPI 3.1](https://makaimap.org/api/v1?spec=openapi))  
**Architecture & Methodology Overview (4-Page Visual Guide):** [docs/MakaiMap_Architecture_Overview.pdf](docs/MakaiMap_Architecture_Overview.pdf)  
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
- **Spatial MST Cluster Optimizer & Cost Sensitivity (`src/engines/clusterOptimizer.ts`, `src/engines/sensitivity.ts`):** Groups contiguous cesspools into 1,095 ranked neighborhood cluster projects (34,356 Priority 1–2 parcels), estimates street/easement piping via Minimum Spanning Trees (MST), compares Gravity vs. Low-Pressure STEP collection and Sewer Extension vs. Decentralized Cluster Plants, evaluates capital and 30-year lifecycle Net Present Cost (0%, 3%, 5% real discount rates) across 8 stress/central/symmetric scenarios plus a 2,000-draw seeded Monte Carlo run, classifies each cluster by stress-robustness tier, and exports printable briefs, CSVs, and QGIS-ready GeoJSON.
- **Free Edge Open Data API (`worker/index.ts`):** Cloudflare Worker serving `/api/v1/overview`, `/parcel`, `/lookup`, `/nearby`, and `/clusters` (including `?robustness=` filtering) in JSON, GeoJSON, and CSV across pre-indexed edge shards.

### Preliminary Statewide Cluster Economics (Reproducible via `npm run sensitivity`)

Cluster economics are highly sensitive to routing tortuosity, trenching cost, land/easement acquisition, Responsible Management Entity (RME) setup, multi-year county sewer rate escalation, and 30-year equipment replacement cycles. Across the 1,095 default Priority 1–2 clusters (`34,356` parcels), modeled preliminary planning outcomes span:

- **Per-cluster capital stress robustness (orthogonal to ROI score):** **74** clusters remain net capital-saving under severe routing + land/RME stress, **369** more (**443** total, 40.5%) under moderate stress, **583** at base engineering midpoint only, and **69** do not save at base.
- **Capital corner-to-engineering bounds:** From **-$312.3M** (-25%) under severe 1.45× collection/trunk routing, +25% pipe, +15% plant, and +$8.5k/home land/RME stress, through **+$518.8M** (+34%) at the base engineering midpoint (excluding land/RME), up to **+$790.8M** (+44%) against upper-bound standalone pricing. An illustrative central benchmark contingent on a placeholder +$3.5k/home land/RME allowance yields **+$337.7M** (+22%); symmetric market-inflation scaling checks (+15% / +30% applied to both sides together, not downside stress tests) scale dollar savings to **+$476.4M–$554.3M** while holding percentage savings near 27–28%.
- **30-year lifecycle NPC range (at 3% real discount rate, 2.5% CPI deflation, 6 kgal/mo median usage):** Across flat FY2027 sewer rates, adopted multi-year rate schedules (Honolulu through 2031, Kauaʻi through 2028, Maui FY2027, Hawaiʻi County $52/mo held), and proposed Hawaiʻi County Bill 183 ($63→$125/mo, pending/unadopted) paired with low-to-high balanced replacement schedules, base midpoint 30-yr NPC savings span **+$460.6M to +$549.1M** (illustrative central benchmark: **+$279.4M to +$367.9M**). Varying decentralized cluster O&M across low/mid/high placeholders (**$300 / $360 / $600/yr per home**) swings the 753 decentralized clusters' lifecycle delta from **+$90.2M** ($300/yr) and **+$62.8M** ($360/yr) to **-$46.4M** ($600/yr)—widening the full 3×3×3 cross (rate paths × replacements × cluster O&M) statewide base midpoint 30-yr NPC to **+$351.3M–$576.4M** (central benchmark: **+$170.2M–$395.2M**). On municipal sewer extensions, mapped-main clusters (283 clusters across Oʻahu, Maui, Hawaiʻi) carry -$143.0M (-$197.0M Bill 183) in sewer bills, while **59 Kauaʻi WWTP-fallback clusters** (no public sewer-main polylines) carry -$51.3M on weaker evidence (+$27.3M lifecycle delta if treated as decentralized). Note the mixed cost perspective: capital is project engineering cost whereas sewer bills are homeowner ratepayer charges (Hawaiʻi County's active $52/mo rate is General-Fund subsidized and understates full county utility cost).
- **Seeded parameter sweep (2,000 draws, placeholder triangular ranges shared across all clusters — not a calibrated probability):** Capital median **+$288.0M** (P10–P90 **+$94.6M to +$499.5M**); 30-yr NPC @3% under adopted schedules median **+$287.7M** (P10–P90 **+$94.4M to +$499.2M**).

All sourced FY2027–FY2032 county sewer schedules, balanced low/mid/high replacement cycles (EPA/manufacturer service-life guidance), inflation assumptions, and placeholder distributions live in `src/engines/costConstants.ts` and are regenerated reproducibly with `npm run sensitivity`.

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
npm run sensitivity        # Reproduce statewide capital, 30-yr NPC, robustness & Monte Carlo report
npm run typecheck:worker   # Strict TypeScript check on Cloudflare Worker
npm run build              # Frontend TypeScript + Vite production bundle
npm test                   # Engine & Worker API integration tests (Vitest)
npm run deploy             # Build & deploy to Cloudflare Workers Static Assets
```

---

## Feedback & Corrections

Spot an outdated sewer line, county grant update, or HAR 11-62 edge case? Open a GitHub Issue or email `feedback@makaimap.org`.

Licensed under the [MIT License](LICENSE).
