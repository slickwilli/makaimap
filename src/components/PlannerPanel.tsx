import { useState } from 'react';
import {
  Activity,
  Check,
  Download,
  FileSpreadsheet,
  GitBranch,
  Layers,
  Link2,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  Waves,
} from 'lucide-react';
import type {
  CesspoolRecord,
  ClusterRobustnessTier,
  ClusterZone,
  OptimizationSummary,
  OptimizerConfig,
} from '../types/cesspool';
import { ROBUSTNESS_TIER_LABELS } from '../engines/sensitivity';

const ROBUSTNESS_BADGE_STYLES: Record<ClusterRobustnessTier, string> = {
  saves_severe_stress: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35',
  saves_moderate_stress: 'bg-teal-500/15 text-teal-200 ring-1 ring-teal-400/30',
  saves_base_only: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30',
  does_not_save_base: 'bg-slate-800 text-slate-300 ring-1 ring-slate-600/60',
};

interface PlannerPanelProps {
  regionName: string;
  optimization: OptimizationSummary;
  config: OptimizerConfig;
  onChangeConfig: (next: OptimizerConfig) => void;
  towns: string[];
  selectedCluster: ClusterZone | null;
  onSelectCluster: (cl: ClusterZone) => void;
  onOpenClusterBrief: (cl: ClusterZone) => void;
  onCopyClusterLink: (cl: ClusterZone) => void;
  cesspools: CesspoolRecord[];
}

export function PlannerPanel({
  regionName,
  optimization,
  config,
  onChangeConfig,
  towns,
  selectedCluster,
  onSelectCluster,
  onOpenClusterBrief,
  onCopyClusterLink,
  cesspools,
}: PlannerPanelProps) {
  const [linkCopied, setLinkCopied] = useState(false);
  const [robustnessFilter, setRobustnessFilter] = useState<'ALL' | ClusterRobustnessTier>('ALL');

  const visibleClusters =
    robustnessFilter === 'ALL'
      ? optimization.clusters
      : optimization.clusters.filter((c) => c.robustnessTier === robustnessFilter);

  const handleCopyClusterLink = (cl: ClusterZone) => {
    onCopyClusterLink(cl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1800);
  };
  const handleExportAllClustersCsv = () => {
    const header = [
      'id',
      'rank',
      'name',
      'ahupuaa',
      'strategy',
      'collection_tech',
      'robustness_tier',
      'parcel_count',
      'priority1_count',
      'tight_lots_unlocked',
      'slr_exposed_count',
      'uic_above_count',
      'mst_pipe_m',
      'nearest_sewer_main_m',
      'cost_per_parcel_cluster',
      'cost_per_parcel_individual',
      'total_savings_usd',
      'savings_pct',
      'total_effluent_gpd',
      'annual_nitrogen_kg_diverted',
      'cost_per_kg_n_10yr',
      'roi_score',
      'centroid_lon',
      'centroid_lat',
    ].join(',');
    const rows = optimization.clusters.map((c) =>
      [
        c.id,
        c.rank,
        `"${c.name}"`,
        `"${c.ahupuaa}"`,
        c.strategy,
        c.collectionTech,
        c.robustnessTier,
        c.parcelCount,
        c.priority1Count,
        c.tightLotsUnlocked,
        c.slrExposedCount,
        c.uicAboveCount,
        c.mstPipeLengthM,
        c.minNearestSewerMainM ?? '',
        c.costPerParcelCluster,
        c.costPerParcelIndividual,
        c.totalSavings,
        c.savingsPct,
        c.totalEffluentGpd,
        c.annualNitrogenKgDiverted,
        c.costPerKgNitrogen10Yr,
        c.roiScore,
        c.centroid[0].toFixed(5),
        c.centroid[1].toFixed(5),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `makaimap-${regionName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-clusters.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllClustersGeoJson = () => {
    const fc = {
      type: 'FeatureCollection',
      metadata: {
        source: 'MakaiMap (makaimap.org) — Independent open-data civic tool',
        regionName,
        config,
        exportedAt: new Date().toISOString(),
      },
      features: optimization.clusters.map((c) => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [c.hull] },
        properties: {
          id: c.id,
          rank: c.rank,
          name: c.name,
          ahupuaa: c.ahupuaa,
          strategy: c.strategy,
          collectionTech: c.collectionTech,
          parcelCount: c.parcelCount,
          priority1Count: c.priority1Count,
          tightLotsUnlocked: c.tightLotsUnlocked,
          mstPipeLengthM: c.mstPipeLengthM,
          minNearestSewerMainM: c.minNearestSewerMainM,
          costPerParcelCluster: c.costPerParcelCluster,
          costPerParcelIndividual: c.costPerParcelIndividual,
          savingsPct: c.savingsPct,
          annualNitrogenKgDiverted: c.annualNitrogenKgDiverted,
          costPerKgNitrogen10Yr: c.costPerKgNitrogen10Yr,
          roiScore: c.roiScore,
        },
      })),
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `makaimap-${regionName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-clusters.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportClusterCsv = (cl: ClusterZone) => {
    const idSet = new Set(cl.parcelIds);
    const members = cesspools.filter((c) => idSet.has(c.id));
    const header = [
      'cluster_name',
      'ahupuaa',
      'tmk',
      'town',
      'zoning_code',
      'priority_level',
      'lot_area_sqft',
      'uic_zone',
      'flood_zone',
      'nearest_sewer_main_m',
      'depth_to_water_m',
      'dist_coast_m',
      'in_sma',
      'in_slr_2050',
      'effluent_gpd',
      'nitrogen_kg_yr',
      'lon',
      'lat',
    ].join(',');
    const rows = members.map((m) =>
      [
        `"${cl.name}"`,
        `"${m.ahupuaa}"`,
        `"${m.tmkFormatted}"`,
        `"${m.town}"`,
        `"${m.zoningCode ?? ''}"`,
        m.priorityLevel,
        m.lotAreaSqFt ?? '',
        `"${m.uicZone ?? ''}"`,
        `"${m.floodZone ?? ''}"`,
        m.nearestSewerMainM ?? '',
        m.depthToWaterM ?? '',
        m.distCoastM ?? '',
        m.inSma,
        m.inSlr2050,
        m.effluentGpd,
        Math.round(m.nitrogenKgDay * 365 * 10) / 10,
        m.lon,
        m.lat,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-parcels.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
        {/* Executive KPI Summary */}
        <div className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/10 via-[#0b1a24] to-teal-500/5 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-200 min-w-0">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="truncate">Neighborhood Cluster Optimizer</span>
            </div>
            <span className="font-mono-code text-[11px] text-slate-300 shrink-0">
              {optimization.consideredParcels.toLocaleString()} parcels
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/90 p-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Clusters Found</div>
              <div className="font-mono-code text-sm font-bold text-cyan-300 mt-0.5">
                {optimization.clusterCount}
              </div>
              <div className="text-[10px] text-slate-400">
                {optimization.clusteredParcels} lots
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/90 p-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">Capital Savings</div>
              <div className="font-mono-code text-sm font-bold text-emerald-400 mt-0.5">
                ${(optimization.totalSavingsAllClusters / 1_000_000).toFixed(1)}M
              </div>
              <div className="text-[10px] text-slate-400">vs. individual</div>
            </div>
            <div className="rounded-xl bg-slate-900/90 p-2 ring-1 ring-slate-800">
              <div className="text-[10px] text-slate-400">N Diverted</div>
              <div className="font-mono-code text-sm font-bold text-teal-300 mt-0.5">
                {(optimization.totalAnnualNitrogenDivertedKg / 1000).toFixed(1)}t/yr
              </div>
              <div className="text-[10px] text-slate-400">reef protection</div>
            </div>
          </div>

          {/* Capital Budget Simulator Output */}
          <div className="rounded-xl border border-teal-500/25 bg-teal-950/30 px-3 py-2 text-[11px] text-teal-100 leading-relaxed">
            <strong>${config.targetBudgetMillions}M CWSRF / Green Fee Budget Impact:</strong>{' '}
            Funds the top <strong>{optimization.fundedClustersUnderBudget} ranked clusters</strong>, converting{' '}
            <strong>{optimization.fundedParcelsUnderBudget} homes</strong> and blocking{' '}
            <strong>{optimization.fundedNitrogenDivertedKg.toLocaleString()} kg N/yr</strong> from local coastal &amp; groundwater.
          </div>
        </div>

        {/* Live Spatial Parameters */}
        <section className="rounded-2xl border border-slate-800 bg-[#0b1a24] p-3.5 space-y-3 text-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            Spatial &amp; Policy Parameters
          </div>

          {/* Priority + Town Filters */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Priority Scope</label>
              <select
                value={config.priorityFilter}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    priorityFilter: e.target.value as OptimizerConfig['priorityFilter'],
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="p1">Priority 1 Only</option>
                <option value="p1_p2">Priority 1 &amp; 2</option>
                <option value="all">All Priorities (1–3)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Ahupuaʻa</label>
              <select
                value={config.townFilter}
                onChange={(e) => onChangeConfig({ ...config, townFilter: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">All {regionName} Ahupuaʻa</option>
                {towns.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">Max Neighbor Pipe Span</span>
                <span className="font-mono-code text-cyan-300">
                  {config.maxSpacingMeters} m ({Math.round(config.maxSpacingMeters * 3.28084)} ft)
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={220}
                step={10}
                value={config.maxSpacingMeters}
                onChange={(e) =>
                  onChangeConfig({ ...config, maxSpacingMeters: Number(e.target.value) })
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">Min Cluster Size</span>
                  <span className="font-mono-code text-cyan-300">{config.minClusterSize} lots</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={20}
                  step={1}
                  value={config.minClusterSize}
                  onChange={(e) =>
                    onChangeConfig({ ...config, minClusterSize: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">Capital Budget</span>
                  <span className="font-mono-code text-emerald-300">
                    ${config.targetBudgetMillions}M
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={40}
                  step={1}
                  value={config.targetBudgetMillions}
                  onChange={(e) =>
                    onChangeConfig({ ...config, targetBudgetMillions: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Selected Cluster Engineering Deep-Dive */}
        {selectedCluster && (
          <section className="rounded-2xl border border-teal-400/45 bg-[#0a1d28] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-300">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Rank #{selectedCluster.rank} · {selectedCluster.town}</span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{selectedCluster.name}</h3>
              </div>
              <div className="rounded-xl bg-teal-500/20 px-2.5 py-1 text-center ring-1 ring-teal-400/40">
                <div className="text-[9px] uppercase tracking-wider text-teal-200">ROI Score</div>
                <div className="font-mono-code text-sm font-bold text-white leading-tight">
                  {selectedCluster.roiScore}
                </div>
              </div>
            </div>

            {/* Strategy & Piping Badges */}
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-1 font-semibold text-cyan-200 ring-1 ring-cyan-500/30">
                <Layers className="h-3 w-3" />
                {selectedCluster.strategy === 'sewer_extension'
                  ? 'County Sewer Main Extension'
                  : 'Decentralized Cluster Plant (MBR)'}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 font-semibold ${ROBUSTNESS_BADGE_STYLES[selectedCluster.robustnessTier]}`}
                title={`Saves capital under ${selectedCluster.savingScenarioIds.length} sensitivity scenarios`}
              >
                {ROBUSTNESS_TIER_LABELS[selectedCluster.robustnessTier]}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-medium text-slate-200 ring-1 ring-slate-700">
                <GitBranch className="h-3 w-3 text-teal-300" />
                {selectedCluster.collectionTech === 'low_pressure_step'
                  ? 'Low-Pressure STEP'
                  : 'Gravity Sewer'}{' '}
                · {selectedCluster.mstPipeLengthM.toLocaleString()} m MST pipe
              </span>
              {selectedCluster.minNearestSewerMainM != null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-1 font-medium text-purple-200 ring-1 ring-purple-500/30">
                  County Sewer Main: {selectedCluster.minNearestSewerMainM} m
                  {selectedCluster.nearestSewerDiameterIn
                    ? ` (${selectedCluster.nearestSewerDiameterIn}″)`
                    : ''}
                </span>
              )}
            </div>

            {/* Cluster Economics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-900/90 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Cluster vs Individual / Home</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono-code font-bold text-teal-300">
                    ${selectedCluster.costPerParcelCluster.toLocaleString()}
                  </span>
                  <span className="font-mono-code text-[11px] text-slate-500 line-through">
                    ${selectedCluster.costPerParcelIndividual.toLocaleString()}
                  </span>
                </div>
                <div className="text-[10px] text-emerald-400 mt-0.5">
                  {selectedCluster.savingsPct >= 0
                    ? `CapEx saves ${selectedCluster.savingsPct}% ($${selectedCluster.totalSavings.toLocaleString()})`
                    : 'CapEx higher · higher N-removal'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  30-yr NPC (3%):{' '}
                  <span
                    className={
                      selectedCluster.lifecycleSavings3PctUsd >= 0
                        ? 'text-teal-300 font-medium'
                        : 'text-amber-300 font-medium'
                    }
                  >
                    {selectedCluster.lifecycleSavings3PctUsd >= 0 ? '+' : '-'}$
                    {Math.abs(selectedCluster.lifecycleSavings3PctUsd).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 p-2.5 ring-1 ring-slate-800">
                <div className="text-[10px] text-slate-400">Reef Efficiency (10-yr)</div>
                <div className="mt-0.5 font-mono-code font-bold text-white">
                  ${selectedCluster.costPerKgNitrogen10Yr}/kg N
                </div>
                <div className="text-[10px] text-cyan-300 mt-0.5">
                  {selectedCluster.annualNitrogenKgDiverted.toLocaleString()} kg N/yr ·{' '}
                  {selectedCluster.totalEffluentGpd.toLocaleString()} gpd
                </div>
              </div>
            </div>

            {/* Rationale List */}
            <ul className="space-y-1 text-[11px] text-slate-300">
              {selectedCluster.rationale.map((line, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <Activity className="h-3.5 w-3.5 shrink-0 text-teal-400 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            {/* Export / Action Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenClusterBrief(selectedCluster)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Action Sheet
              </button>
              <button
                type="button"
                onClick={() => handleCopyClusterLink(selectedCluster)}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:border-teal-400/50 hover:text-teal-200 transition-colors cursor-pointer"
                title="Copy shareable link to this cluster"
              >
                {linkCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                {linkCopied ? 'Copied' : 'Link'}
              </button>
              <button
                type="button"
                onClick={() => handleExportClusterCsv(selectedCluster)}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:border-teal-400/50 hover:text-teal-200 transition-colors cursor-pointer"
                title="Download TMK parcel list as CSV"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </section>
        )}

        {/* Ranked Top-ROI Cluster Leaderboard */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Ranked Clusters ({visibleClusters.length}
              {robustnessFilter !== 'ALL' ? `/${optimization.clusters.length}` : ''})
            </h3>
            {optimization.clusters.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportAllClustersCsv}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-teal-400/50 hover:text-teal-200 transition-colors cursor-pointer"
                  title="Download all ranked clusters in this region as CSV"
                >
                  <Download className="h-3 w-3" />
                  All CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportAllClustersGeoJson}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 hover:border-cyan-400/50 hover:text-cyan-100 transition-colors cursor-pointer"
                  title="Download all cluster polygons as GeoJSON for QGIS / ArcGIS"
                >
                  <Download className="h-3 w-3" />
                  GeoJSON
                </button>
              </div>
            )}
          </div>

          {optimization.clusters.length > 0 && (
            <div className="flex items-center gap-2 px-0.5">
              <label htmlFor="robustness-filter" className="text-[10px] text-slate-400 shrink-0">
                Cost Robustness:
              </label>
              <select
                id="robustness-filter"
                value={robustnessFilter}
                onChange={(e) =>
                  setRobustnessFilter(e.target.value as 'ALL' | ClusterRobustnessTier)
                }
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 focus:border-teal-400 focus:outline-none"
              >
                <option value="ALL">All Tiers ({optimization.clusters.length})</option>
                {(Object.keys(ROBUSTNESS_TIER_LABELS) as ClusterRobustnessTier[]).map((tier) => {
                  const cnt = optimization.clusters.filter((c) => c.robustnessTier === tier).length;
                  return (
                    <option key={tier} value={tier}>
                      {ROBUSTNESS_TIER_LABELS[tier]} ({cnt})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {visibleClusters.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
              {optimization.clusters.length === 0
                ? 'No clusters match the current spacing and size constraints. Try increasing Max Neighbor Pipe Span or lowering Min Cluster Size.'
                : 'No clusters in this region match the selected robustness tier filter.'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {visibleClusters.map((cl) => {
                const isSelected = selectedCluster?.id === cl.id;
                return (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={() => onSelectCluster(cl)}
                    className={`w-full rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-teal-400/70 bg-teal-500/12 shadow-md'
                        : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-600 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono-code text-[10px] font-bold text-teal-300">
                          {cl.rank}
                        </span>
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {cl.name}
                        </span>
                      </div>
                      <span className="font-mono-code text-xs font-bold text-teal-300 shrink-0">
                        ROI {cl.roiScore}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${ROBUSTNESS_BADGE_STYLES[cl.robustnessTier]}`}
                      >
                        {ROBUSTNESS_TIER_LABELS[cl.robustnessTier]}
                      </span>
                      <span>
                        <strong className="text-slate-200">{cl.parcelCount}</strong> lots ({cl.priority1Count} P1)
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-emerald-400">
                        <TrendingDown className="h-3 w-3" />
                        ${cl.costPerParcelCluster.toLocaleString()}/lot
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-cyan-300">
                        <Waves className="h-3 w-3" />
                        {cl.annualNitrogenKgDiverted.toLocaleString()} kg N/yr
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
