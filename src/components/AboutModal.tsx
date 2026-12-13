import { Database, ExternalLink, Mail, Scale, ShieldCheck, X } from 'lucide-react';
import type { RegionDataset } from '../types/cesspool';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
  meta: RegionDataset['meta'];
}

export function AboutModal({ open, onClose, meta }: AboutModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto custom-scroll rounded-2xl border border-slate-700 bg-[#0a1822] p-6 text-slate-200 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-teal-400">
              Data Provenance &amp; Engineering Methodology
            </div>
            <h2 className="font-display text-2xl text-white mt-0.5">
              How MakaiMap Works
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs leading-relaxed text-slate-300">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
            <h3 className="flex items-center gap-2 font-bold text-slate-100">
              <Database className="h-4 w-4 text-teal-400" />
              100% Official Hawaiʻi Statewide GIS Data
            </h3>
            <p>
              Currently viewing <strong>{meta.regionName} ({meta.county} County)</strong> with{' '}
              <strong>{meta.totalCesspools.toLocaleString()} real cesspools</strong> ingested directly from the Hawaiʻi Statewide GIS Program (<code>geodata.hawaii.gov</code>) and County GIS feeds:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-400">
              {meta.sewerMainCount > 0 && (
                <li><strong>County Municipal Sewer Mains</strong> (Honolulu <code>honolulugis</code>, Maui <code>MauiCountyGIS</code>, Hawaiʻi County <code>DEMWWD</code>) — <strong>{meta.sewerMainCount.toLocaleString()} active mains</strong> in this region ({meta.sewerWithin150mCount} cesspools within 150 m)</li>
              )}
              <li><code>Infrastructure/MapServer/32, 33, 34</code> — UH Sea Grant / DOH HCPT Cesspools &amp; Official Priority Blocks (Levels 1–3, groundwater depth, NRCS soils, Ksat, 2030/2050 SLR)</li>
              <li><code>Infrastructure/MapServer/22–26, 29</code> — DOH County OSDS (effluent gpd, nitrogen/phosphorus flux) &amp; Wastewater Treatment Facilities</li>
              <li><code>FreshWater/MapServer/17</code> — DOH Underground Injection Control (UIC) drinking-water aquifer boundary ({meta.uicAboveCount} parcels above UIC line)</li>
              <li><code>ParcelsZoning/MapServer</code> — County Zoning, TMK Parcel boundary footprints, qPublic tax links &amp; Coastal SMA</li>
              <li><code>Hazards/MapServer</code> &amp; <code>HistoricCultural/MapServer/1</code> — FEMA DFIRM flood zones ({meta.sfhaCount} SFHA lots) &amp; Official Ahupuaʻa boundaries</li>
              <li><strong>Address Lookup:</strong> Honolulu DPP official Address Points + live Hawaiʻi-scoped ArcGIS World Geocoder for street-address-to-TMK conversion across all four counties.</li>
            </ul>
            <div className="text-[11px] text-slate-500 pt-1">
              Last fetched: {new Date(meta.fetchedAt).toLocaleString()} · Designed to scale statewide to Kauaʻi, Maui Nui, and Hawaiʻi Island by adding region bounding boxes.
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
            <h3 className="flex items-center gap-2 font-bold text-slate-100">
              <Scale className="h-4 w-4 text-cyan-400" />
              HAR Title 11, Chapter 62 &amp; Spatial MST Cluster Optimizer
            </h3>
            <p>
              <strong>Parcel Screening:</strong> Evaluates every TMK against DOH HAR §11-62 rules—including the 10,000 sq ft minimum lot threshold, 3 ft vertical separation to seasonal groundwater, 100 ft coastal/stream setbacks, NRCS soil limitations, and Honolulu SMA / 2030–2050 SLR overlays.
            </p>
            <p>
              <strong>Cluster Optimization:</strong> Builds a spatial proximity graph across parcels, splits oversized groups into realistic neighborhood projects, computes a <strong>Minimum Spanning Tree (MST)</strong> (×1.22 routing factor) to estimate street/easement piping, selects Gravity vs. Low-Pressure STEP based on terrain relief, and ranks clusters by ROI combining Priority 1 urgency, tight-lot unlock rate, per-home savings, and 10-year $/kg nitrogen diverted.
            </p>
          </div>

          <div className="rounded-xl border border-teal-500/30 bg-teal-950/20 p-4 space-y-2">
            <h3 className="flex items-center justify-between gap-2 font-bold text-teal-100">
              <span>Public Open Data API (v1 · Free &amp; CORS-Enabled)</span>
              <a
                href="/api/v1"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-teal-500/20 px-2 py-0.5 text-[11px] font-semibold text-teal-200 ring-1 ring-teal-400/35 hover:bg-teal-500/30"
              >
                Open /api/v1 <ExternalLink className="h-3 w-3" />
              </a>
            </h3>
            <p className="text-slate-300">
              Developers, journalists, civil engineers, and county planners can query all <strong>82,141 statewide cesspools</strong> directly in JSON, GeoJSON, or CSV (OpenAPI 3.1 spec at{' '}
              <a href="/api/v1?spec=openapi" target="_blank" rel="noreferrer" className="text-teal-300 hover:underline">
                <code>/api/v1?spec=openapi</code>
              </a>
              ):
            </p>
            <ul className="space-y-1 font-mono-code text-[11px] text-teal-200/90">
              <li>GET /api/v1/overview</li>
              <li>GET /api/v1/parcel?tmk=141016018&amp;income=115000&amp;householdSize=3</li>
              <li>GET /api/v1/lookup?address=41-738+Kalanianaole+Hwy,+Waimanalo</li>
              <li>GET /api/v1/nearby?lat=21.335&amp;lon=-157.695&amp;radius=500&amp;format=geojson</li>
              <li>GET /api/v1/clusters?region=oahu-windward&amp;format=csv</li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1.5">
            <h3 className="flex items-center gap-2 font-bold text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Non-Commercial Civic Project &amp; Disclaimers
            </h3>
            <p className="text-emerald-200/90">
              <strong>Free, non-commercial weekend civic project:</strong> MakaiMap has no ads, no paywalls, no accounts, no contractor referrals or lead generation, and does not log or sell individual parcel lookups.
            </p>
            <p>
              Financial aid matching models current 2026 Hawaiʻi pathways including the <strong>HGIA Cesspool Conversion Loan Program (Act 204 · ≤140% HHFDC AMI)</strong>, Kauaʻi County's Ordinance 1104 grant, EPA engineering design assistance, USDA Section 504 rural loans/grants, and DOH Clean Water SRF community funds.
            </p>
            <p className="text-slate-400">
              This is a preliminary planning and public-awareness tool—not a stamped civil engineering design or official financing commitment. Final designs require a Hawaiʻi-licensed civil engineer and DOH Wastewater Branch approval.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px]">
              <a
                href="https://geoportal.hawaii.gov/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-teal-300 hover:underline"
              >
                Hawaiʻi Statewide GIS <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://health.hawaii.gov/wastewater/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-teal-300 hover:underline"
              >
                DOH Wastewater Branch <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://gems.hawaii.gov/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-teal-300 hover:underline"
              >
                HGIA (Cesspool Loan Program) <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="/guide/"
                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 font-medium text-teal-200 ring-1 ring-teal-500/30 hover:bg-slate-700"
              >
                Conversion Guide &amp; FAQ
              </a>
              <a
                href="https://github.com/slickwilli/makaimap"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 font-medium text-slate-200 ring-1 ring-slate-700 hover:border-teal-400/50 hover:text-teal-200"
              >
                GitHub (MIT) <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`mailto:feedback@makaimap.org?subject=${encodeURIComponent('MakaiMap Feedback / Data Update')}&body=${encodeURIComponent(`Hi MakaiMap team,\n\nPage link: ${typeof window !== 'undefined' ? window.location.href : 'https://makaimap.org'}\n\nFeedback or data correction:\n`)}`}
                className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 px-2 py-0.5 font-medium text-teal-200 ring-1 ring-teal-500/30 hover:bg-teal-500/25"
              >
                <Mail className="h-3 w-3" />
                Send Feedback / Flag Data
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
