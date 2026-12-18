# MakaiMap — Hawaiʻi Cesspool Conversion & Cluster Planner

**Live site:** https://makaimap.org  
**2-Minute Visual Rundown:** https://makaimap.org/guide/#video-overview  
**Conversion Guide & FAQ:** https://makaimap.org/guide/  
**Open Data API:** https://makaimap.org/api/v1 ([OpenAPI 3.1](https://makaimap.org/api/v1?spec=openapi))  
**Architecture & Methodology Overview (4-Page Visual Guide):** [docs/MakaiMap_Architecture_Overview.pdf](docs/MakaiMap_Architecture_Overview.pdf)  
**Technical White Paper:** [docs/MakaiMap_Technical_White_Paper.pdf](docs/MakaiMap_Technical_White_Paper.pdf)  
**Reproducibility Manifest & Checksums:** [docs/results-manifest.json](docs/results-manifest.json)

> **Independent Civic Tool — Not an Official Government Site:** MakaiMap is a free, non-commercial open-data project built on public Hawaiʻi State and County GIS datasets. It is not affiliated with or endorsed by the State of Hawaiʻi, DOH, HGIA, or any County agency. No ads, no accounts, no contractor referrals, and no tracking of individual parcel lookups. Final wastewater designs always require a site percolation evaluation and stamped plans from a Hawaiʻi-licensed civil engineer reviewed by the Hawaiʻi Department of Health (DOH) Wastewater Branch.

---

## What It Does

Under **Act 125**, roughly 83,000+ unlined cesspools across Hawaiʻi must be upgraded, converted, or connected to municipal sewer by **January 1, 2050**. Existing public maps tell homeowners their hazard priority tier (1–3), leaving residents and local planners on their own to connect lot rules, sewer proximity, financing, and neighborhood-scale solutions.

MakaiMap brings **all 82,141 UH Sea Grant / DOH HCPT mapped cesspools** (across **69,203 unique TMK parcels**, reconciling parcel-conserved effluent to **47.89 MGD** vs. the State CCWG Act 170 4-island reference of **49.03 MGD**) across Oʻahu, Kauaʻi, Maui, and Hawaiʻi Island into one interactive map and public API:

- **Street Address → TMK Parcel Lookup:** Type any Hawaiʻi street address (or TMK / Ahupuaʻa) to jump directly to a parcel across all 4 major counties.
- **HAR Title 11, Chapter 62 & UIC Screening (`src/engines/feasibility.ts`):** Preliminary site checks for the 10,000 sq ft minimum lot threshold, groundwater separation, DOH Underground Injection Control (UIC) drinking-water aquifer boundary, NRCS soils, 100 ft shoreline/stream setbacks, FEMA DFIRM flood zones, coastal SMA, 2030/2050 sea-level rise, and exact distance to county sewer mains—emitting explicit `no_feasible_standalone` classifications alongside `no_gis_flag` / `verify` / `gis_blocker` pills.
- **Real Municipal Sewer Mains & Visual Distance Lines:** Maps official public sewer-main polylines across **Honolulu**, **Maui**, and **Hawaiʻi County** and draws a live measurement line from any selected parcel to the closest street main.
- **2026 County-Aware Financial Aid Estimator (`src/engines/financialAid.ts`):** Matches households against 2026 county AMI tables for the **HGIA Cesspool Conversion Loan Program (Act 204)**, **Kauaʻi County Ordinance 1104 grants (up to $20k)**, **EPA engineering design assistance**, **USDA Section 504 rural loans/grants**, and **DOH CWSRF** community cluster funding.
- **Spatial MST Cluster Optimizer & Cost Sensitivity (`src/engines/clusterOptimizer.ts`, `src/engines/sensitivity.ts`):** Uses connectivity-preserving MST edge-cut partitioning to group contiguous Priority 1–2 cesspools into **1,056 ranked neighborhood cluster projects** (`34,356` cesspool systems on `28,226` unique TMKs, max MST edge `120.0 m`, 0 spacing violations), estimates street/easement piping via Prim's MST, compares Gravity vs. Low-Pressure STEP collection and Sewer Extension vs. Decentralized Cluster Plants, evaluates capital and 30-year lifecycle Net Present Cost (0%, 3%, 5% real discount rates) across 9 stress/central/symmetric/coastal scenarios plus a unique-TMK consolidation check and 2,000-draw seeded parameter sweep, classifies each cluster by stress-robustness tier, and exports printable briefs, CSVs, and QGIS-ready GeoJSON.
- **Free Edge Open Data API (`worker/index.ts`):** Cloudflare Worker serving `/api/v1/overview`, `/parcel`, `/lookup`, `/nearby`, and `/clusters` (including `?robustness=` filtering) in JSON, GeoJSON, and CSV across pre-indexed edge shards.

### Preliminary Statewide Cluster Economics (Reproducible via `npm run sensitivity`)

Cluster economics are highly sensitive to routing tortuosity, trenching cost, land/easement acquisition, Responsible Management Entity (RME) setup, multi-year county sewer rate escalation, 30-year equipment replacement cycles, and whether lots even have a feasible standalone alternative. Across the **1,056 default Priority 1–2 clusters** (`34,356` cesspool systems on `28,226` unique TMKs; `1,457.9 t/yr` gross N diverted vs. `382.7–584.0 t/yr` incremental N reduction), we separate comparable feasible-lot economics from infrastructure enablement:

- **1. Pure-Feasible Clusters (lead comparable economics — 790 clusters, 25,549 lots, zero infeasible standalone sites):** **283 of 790 (35.8%)** remain net capital-saving under moderate stress (**7** under severe stress, **445** base-only, **62** non-saving), yielding **+$355.5M (+32%)** at the base midpoint and **+$221.6M (+20%)** at the illustrative central benchmark (+$3.5k/home land/RME placeholder).
- **2. Infrastructure Enablement (5,999 `no_feasible_standalone` lots · 17.5% of clustered systems):** Across **266 clusters** (173 majority-infeasible), sites fail all individual options in GIS screening and carry **$312.8M** in hypothetical infeasible-ATU proxy cost (driving 85 of the 92 full-portfolio severe-stress clusters). For these neighborhoods, shared infrastructure is an enablement pathway rather than a pure savings comparison.
- **3. Full Hypothetical-ATU-Inclusive Portfolio (1,056 clusters) & Sensitivity Bounds:** **92** clusters save under severe stress, **381** more (**473** total, 44.8%) under moderate stress, **520** at base only, and **63** do not save at base. Capital outcomes span **-$278.3M (-22%)** under severe corner stress through **+$542.2M (+36%)** at the base midpoint (excluding land/RME) up to **+$814.2M (+45%)** against high-end standalone pricing, with an illustrative central benchmark of **+$362.8M (+24%)** and symmetric market-inflation scaling checks (+15% / +30%) of **+$503.3M–$584.6M (+29%)**. A Puakō-derived coastal basalt stress test (local sensitivity, not a global recalibration) reaches **-$689.9M (-45%, 12/1,056)**. Consolidating costs onto **28,302 unique per-cluster TMK connections** (holding fixed pipe and base plant constant) yields **+$386.2M (+30%, 853/1,056; 342 mod+ / 59 severe)** at base and **+$233.0M (+18%)** at central.
- **30-year lifecycle NPC range (at 3% real discount rate, 2.5% CPI deflation, 6 kgal/mo median usage):** Across the full 3×3×3 cross (flat FY2027 sewer rates / adopted FY27–32 schedules / pending Hawaiʻi County Bill 183 × low/mid/high balanced replacements × **$300 / $360 / $600/yr** decentralized cluster O&M placeholders), statewide base midpoint 30-yr NPC spans **+$375.9M to +$599.3M** (illustrative central: **+$196.5M to +$419.9M**; core rate × replacement at $360/yr O&M is **+$486.1M–$571.7M** base / **+$306.8M–$392.4M** central). Varying decentralized O&M swings the 726 decentralized clusters from **+$90.2M** ($300/yr) and **+$62.7M** ($360/yr) to **-$47.6M** ($600/yr). On municipal sewer extensions, 273 mapped-main clusters carry -$143.0M (-$195.5M Bill 183) in sewer bills, while **57 Kauaʻi WWTP-fallback clusters** (no public sewer-main polylines) carry -$48.2M (+$25.8M if decentralized). Note the mixed cost perspective: capital is project engineering cost whereas sewer bills are homeowner ratepayer charges (Hawaiʻi County's active $52/mo rate is General-Fund subsidized and understates full county utility cost).
- **Seeded parameter sweep (2,000 draws, placeholder triangular ranges — not a calibrated probability):** Capital median **+$315.3M** (P10–P90 **+$122.3M to +$528.2M**); 30-yr NPC @3% under adopted schedules median **+$315.0M** (P10–P90 **+$122.0M to +$527.9M**).
- **Single-site External Validation (`npm run benchmark:puako`):** Benchmarked against the full 2015 AQUA Engineering Puakō PER (159 developed lots, 147 new systems). Unified MST pipe (`6,237 m`) tracks AQUA Table 6 (`5,928.36 m`) within **+5.2%** (phased `-11.3%`; preliminary single-site evidence). In 2026$ (ENR CCI 1.42×), a derived all-E-One shared counterfactual (**$90,653/lot**) carries a **+13.2%** upfront premium over cesspool-to-ATU (**$80,116/lot**), paid back in **3.7–4.0 years** via O&M savings; reconciling AQUA's Section 3.3.6 O&M ($254.8k/yr vs. Table 12 $239.2k/yr) confirms Option 2 leads 20-yr NPV by **7.4%** vs. Option 3 and **9.5%** vs. Option 1 (conventional growing annuity: **7.5%** / **9.6%**).

All sourced FY2027–FY2032 county sewer schedules, balanced low/mid/high replacement cycles, inflation assumptions, and placeholder distributions live in `src/engines/costConstants.ts` and are regenerated reproducibly with `npm run sensitivity`, `npm run benchmark:puako`, and `npm run manifest` ([docs/results-manifest.json](docs/results-manifest.json)).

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
npm run reconcile-osds     # Audit & apply strict 9-digit TMK join + 1/k parcel OSDS load conservation
npm run sensitivity        # Reproduce statewide capital, 30-yr NPC, denominator audit & parameter sweep
npm run benchmark:puako    # Reproduce full 2015 AQUA Engineering Puakō PER validation & 3-method NPV
npm run manifest           # Regenerate docs/results-manifest.json with SHA-256 source/data checksums
npm run typecheck:worker   # Strict TypeScript check on Cloudflare Worker
npm run build              # Frontend TypeScript + Vite production bundle
npm test                   # Engine & Worker API integration tests (Vitest)
npm run deploy             # Build & deploy to Cloudflare Workers Static Assets
```

---

## Feedback & Corrections

Spot an outdated sewer line, county grant update, or HAR 11-62 edge case? Open a GitHub Issue or email `feedback@makaimap.org`.

Licensed under the [MIT License](LICENSE).
