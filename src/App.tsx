import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Loader2, RotateCcw, X } from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { ApiExplorerModal } from './components/ApiExplorerModal';
import { BriefModal, type BriefPayload } from './components/BriefModal';
import { HeaderBar, type AppMode } from './components/HeaderBar';
import { HomeownerPanel } from './components/HomeownerPanel';
import { MapCanvas } from './components/MapCanvas';
import { PlannerPanel } from './components/PlannerPanel';
import { runClusterOptimization } from './engines/clusterOptimizer';
import { evaluateParcelFeasibility } from './engines/feasibility';
import { evaluateFinancialAid } from './engines/financialAid';
import {
  findNearestCesspool,
  findRegionForCoordinate,
  geocodeHawaiiAddress,
  reverseGeocodeHawaii,
} from './engines/geocoder';
import type {
  CesspoolRecord,
  ClusterZone,
  HouseholdProfile,
  OptimizerConfig,
  ParcelFeasibility,
  RegionDataset,
  RegionManifestEntry,
} from './types/cesspool';

const DEFAULT_OPTIMIZER_CONFIG: OptimizerConfig = {
  maxSpacingMeters: 120,
  minClusterSize: 8,
  maxClusterSize: 55,
  priorityFilter: 'p1_p2',
  townFilter: 'ALL',
  targetBudgetMillions: 15,
};

const DEFAULT_HOUSEHOLD: HouseholdProfile = {
  householdSize: 3,
  annualIncome: 115000,
  isPrimaryResidence: true,
  isSenior62Plus: false,
  isRuralEligible: true,
};

const LEGACY_REGION_ALIASES: Record<string, string> = {
  'windward-oahu': 'oahu-windward',
  'kauai-east': 'kauai-east-north',
  'maui-upcountry': 'maui-upcountry-east',
  'kona-hawaii': 'hawaii-kona-kau',
};

function normalizeRegionId(raw: string | null): string {
  if (!raw) return 'oahu-windward';
  return LEGACY_REGION_ALIASES[raw] ?? raw;
}

function readInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    region: normalizeRegionId(params.get('region')),
    tmk: params.get('tmk')?.replace(/\D/g, '') || null,
    cluster: params.get('cluster') || null,
    mode: (params.get('mode') === 'planner' ? 'planner' : 'homeowner') as AppMode,
  };
}

function buildShareUrl(opts: {
  regionId: string;
  mode: AppMode;
  tmk?: string | null;
  clusterId?: string | null;
}): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('region', opts.regionId);
  if (opts.mode === 'planner') {
    url.searchParams.set('mode', 'planner');
    if (opts.clusterId) url.searchParams.set('cluster', opts.clusterId);
  } else if (opts.tmk) {
    url.searchParams.set('tmk', opts.tmk);
  }
  return url.toString();
}

const WELCOME_TOAST_KEY = 'makaimap_welcome_toast_v1';

function shouldShowWelcomeToast(hasDeepLink: boolean): boolean {
  if (hasDeepLink) return false;
  try {
    return window.localStorage.getItem(WELCOME_TOAST_KEY) !== 'dismissed';
  } catch {
    return true;
  }
}

function persistWelcomeToastDismissed() {
  try {
    window.localStorage.setItem(WELCOME_TOAST_KEY, 'dismissed');
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export default function App() {
  const initialParams = useRef(readInitialUrlParams());
  const datasetCacheRef = useRef(new Map<string, RegionDataset>());

  const [regions, setRegions] = useState<RegionManifestEntry[]>([]);
  const [activeRegionId, setActiveRegionId] = useState<string>(initialParams.current.region);
  const [dataset, setDataset] = useState<RegionDataset | null>(null);
  const [regionLoading, setRegionLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<AppMode>(initialParams.current.mode);
  const [panelOpen, setPanelOpen] = useState<boolean>(true);
  const [selectedCesspoolId, setSelectedCesspoolId] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    initialParams.current.cluster
  );
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);

  const [optimizerConfig, setOptimizerConfig] = useState<OptimizerConfig>(DEFAULT_OPTIMIZER_CONFIG);
  const [household, setHousehold] = useState<HouseholdProfile>(DEFAULT_HOUSEHOLD);
  const [flyTarget, setFlyTarget] = useState<{
    lon: number;
    lat: number;
    zoom?: number;
    seq: number;
  } | null>(null);

  const [geocoding, setGeocoding] = useState(false);
  const [geocodedPin, setGeocodedPin] = useState<{ lon: number; lat: number; label: string } | null>(
    null
  );
  const [addressBanner, setAddressBanner] = useState<{
    status: 'matched' | 'not_mapped' | 'outside_regions';
    address: string;
    message: string;
    nearestCesspool?: CesspoolRecord | null;
    nearestDistanceM?: number;
  } | null>(null);

  // Pending post-region-switch geocode match target
  const pendingGeocodeRef = useRef<{ lon: number; lat: number; address: string } | null>(null);
  const initialDeepLinkAppliedRef = useRef(false);

  const [briefPayload, setBriefPayload] = useState<BriefPayload | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [apiExplorerOpen, setApiExplorerOpen] = useState(false);
  const [showWelcomeToast, setShowWelcomeToast] = useState<boolean>(() =>
    shouldShowWelcomeToast(Boolean(initialParams.current.tmk || initialParams.current.cluster))
  );

  const dismissWelcomeToast = useCallback(() => {
    setShowWelcomeToast(false);
    persistWelcomeToastDismissed();
  }, []);

  // 1. Load region manifest once
  useEffect(() => {
    fetch('/data/regions.json')
      .then((res) => res.json() as Promise<RegionManifestEntry[]>)
      .then((list) => {
        setRegions(list);
        if (!list.some((r) => r.id === activeRegionId) && list[0]) {
          setActiveRegionId(list[0].id);
        }
      })
      .catch(() => {
        // Fallback single region if manifest missing
        setRegions([
          {
            id: 'oahu-windward',
            name: 'Windward & Koʻolauloa Oʻahu',
            shortName: 'Oʻahu · Windward & Koʻolauloa',
            subtitle: 'Waimānalo · Kailua · Kāneʻohe · Kahaluʻu · Lāʻie · Kahuku',
            county: 'Honolulu',
            island: 'Oahu',
            bbox: [-158.03, 21.31, -157.66, 21.72],
            center: [-157.84, 21.48],
            zoom: 10.9,
            hasSewerMains: true,
            totalCesspools: 3355,
            priority1Count: 1400,
          },
        ]);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Load active region dataset (with in-memory caching for instant island switching)
  useEffect(() => {
    let active = true;
    const cached = datasetCacheRef.current.get(activeRegionId);
    if (cached) {
      setDataset(cached);
      setRegionLoading(false);
      return;
    }

    setRegionLoading(true);
    fetch(`/data/${activeRegionId}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RegionDataset>;
      })
      .then((data) => {
        if (!active) return;
        datasetCacheRef.current.set(activeRegionId, data);
        setDataset(data);
        setRegionLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(`Failed to load ${activeRegionId} GIS dataset: ${err.message}`);
        setRegionLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeRegionId]);

  // Precompute HAR 11-62 feasibility for active region
  const feasibilityById = useMemo(() => {
    const map = new Map<string, ParcelFeasibility>();
    if (!dataset) return map;
    for (const cp of dataset.cesspools) {
      map.set(cp.id, evaluateParcelFeasibility(cp));
    }
    return map;
  }, [dataset]);

  // Run spatial cluster optimizer
  const optimization = useMemo(() => {
    if (!dataset) {
      return {
        config: optimizerConfig,
        consideredParcels: 0,
        clusteredParcels: 0,
        individualOnlyParcels: 0,
        clusterCount: 0,
        clusters: [],
        parcelToClusterId: new Map<string, string>(),
        totalIndividualCostAllClusters: 0,
        totalClusterCostAllClusters: 0,
        totalSavingsAllClusters: 0,
        totalAnnualNitrogenDivertedKg: 0,
        fundedClustersUnderBudget: 0,
        fundedParcelsUnderBudget: 0,
        fundedNitrogenDivertedKg: 0,
      };
    }
    return runClusterOptimization(dataset.cesspools, feasibilityById, optimizerConfig);
  }, [dataset, feasibilityById, optimizerConfig]);

  // Apply initial URL deep-link (?tmk=... or ?cluster=...) once the first dataset loads
  useEffect(() => {
    if (!dataset || initialDeepLinkAppliedRef.current) return;
    initialDeepLinkAppliedRef.current = true;
    const { tmk, cluster, mode: initMode } = initialParams.current;

    if (tmk) {
      const match = dataset.cesspools.find((c) => c.tmk === tmk || c.tmk.startsWith(tmk));
      if (match) {
        setSelectedCesspoolId(match.id);
        setMode('homeowner');
        setFlyTarget((prev) => ({
          lon: match.lon,
          lat: match.lat,
          zoom: 15.4,
          seq: (prev?.seq ?? 0) + 1,
        }));
        return;
      }
    }
    if (initMode === 'planner' && cluster) {
      const foundCluster = optimization.clusters.find((c) => c.id === cluster);
      if (foundCluster) {
        setSelectedClusterId(foundCluster.id);
        setFlyTarget((prev) => ({
          lon: foundCluster.centroid[0],
          lat: foundCluster.centroid[1],
          zoom: 14.3,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    }
  }, [dataset, optimization.clusters]);

  // Apply pending cross-island address lookup once target island loads
  const applyAddressMatchOnDataset = useCallback(
    (lon: number, lat: number, matchedAddress: string, ds: RegionDataset) => {
      const nearest = findNearestCesspool(lon, lat, ds.cesspools);
      if (nearest && nearest.distanceM <= 55) {
        setSelectedCesspoolId(nearest.cesspool.id);
        setResolvedAddress(nearest.cesspool.streetAddress || matchedAddress);
        setGeocodedPin(null);
        setMode('homeowner');
        setPanelOpen(true);
        setAddressBanner({
          status: 'matched',
          address: matchedAddress,
          message: `Matched to TMK ${nearest.cesspool.tmkFormatted} (${nearest.cesspool.ahupuaa} Ahupuaʻa · Priority ${nearest.cesspool.priorityLevel}).`,
        });
        setFlyTarget((prev) => ({
          lon: nearest.cesspool.lon,
          lat: nearest.cesspool.lat,
          zoom: 16.0,
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else {
        setSelectedCesspoolId(null);
        setGeocodedPin({ lon, lat, label: matchedAddress });
        setMode('homeowner');
        setPanelOpen(true);
        setAddressBanner({
          status: 'not_mapped',
          address: matchedAddress,
          message:
            'No cesspool is mapped at this exact address in the State HCPT dataset (this lot may already be on municipal sewer or a permitted septic system).',
          nearestCesspool: nearest?.cesspool ?? null,
          nearestDistanceM: nearest?.distanceM,
        });
        setFlyTarget((prev) => ({
          lon,
          lat,
          zoom: 15.8,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!dataset || !pendingGeocodeRef.current) return;
    const pending = pendingGeocodeRef.current;
    pendingGeocodeRef.current = null;
    applyAddressMatchOnDataset(pending.lon, pending.lat, pending.address, dataset);
  }, [dataset, applyAddressMatchOnDataset]);

  // Selected cesspool & reverse-geocode fallback on Neighbor Islands
  const selectedCesspool = useMemo(
    () => dataset?.cesspools.find((c) => c.id === selectedCesspoolId) ?? null,
    [dataset, selectedCesspoolId]
  );

  useEffect(() => {
    if (!selectedCesspool) {
      setResolvedAddress(null);
      return;
    }
    if (selectedCesspool.streetAddress) {
      setResolvedAddress(selectedCesspool.streetAddress);
      return;
    }
    let cancelled = false;
    setResolvedAddress(null);
    reverseGeocodeHawaii(selectedCesspool.lon, selectedCesspool.lat).then((addr) => {
      if (!cancelled && addr) setResolvedAddress(addr);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCesspool]);

  const selectedFeasibility = selectedCesspool
    ? feasibilityById.get(selectedCesspool.id) ?? null
    : null;

  const selectedCesspoolCluster = useMemo(() => {
    if (!selectedCesspool) return null;
    const clId = optimization.parcelToClusterId.get(selectedCesspool.id);
    return clId ? optimization.clusters.find((c) => c.id === clId) ?? null : null;
  }, [selectedCesspool, optimization]);

  const activeCluster = useMemo(() => {
    if (selectedClusterId) {
      const found = optimization.clusters.find((c) => c.id === selectedClusterId);
      if (found) return found;
    }
    return optimization.clusters[0] ?? null;
  }, [selectedClusterId, optimization.clusters]);

  // Sync URL query params cleanly for instant browser sharing / bookmarks
  useEffect(() => {
    if (!dataset) return;
    const nextUrl = buildShareUrl({
      regionId: activeRegionId,
      mode,
      tmk: selectedCesspool?.tmk ?? null,
      clusterId: activeCluster?.id ?? null,
    });
    window.history.replaceState(null, '', nextUrl);
  }, [dataset, activeRegionId, mode, selectedCesspool?.tmk, activeCluster?.id]);

  // 3 compelling real example lots for whichever island is active
  const featuredLots = useMemo(() => {
    if (!dataset) return [];
    const results: { label: string; tag: string; cesspool: CesspoolRecord }[] = [];

    const severeCoastal = dataset.cesspools.find((c) => {
      const f = feasibilityById.get(c.id);
      return (
        c.priorityLevel === 1 &&
        (c.inSlr2050 || c.inSma) &&
        f?.overallDifficulty === 'severe' &&
        optimization.parcelToClusterId.has(c.id)
      );
    });
    if (severeCoastal) {
      results.push({
        label: `Coastal ${severeCoastal.ahupuaa} · SLR/SMA Cluster`,
        tag: 'Priority 1',
        cesspool: severeCoastal,
      });
    }

    const nearSewer = dataset.cesspools.find(
      (c) =>
        c.priorityLevel === 1 &&
        c.nearestSewerMainM != null &&
        c.nearestSewerMainM <= 55 &&
        c.id !== severeCoastal?.id
    );
    if (nearSewer) {
      results.push({
        label: `${nearSewer.ahupuaa} · ${Math.round(nearSewer.nearestSewerMainM! * 3.28084)} ft to City Sewer`,
        tag: 'Sewer Ready',
        cesspool: nearSewer,
      });
    } else {
      const uicCluster = dataset.cesspools.find(
        (c) =>
          c.priorityLevel === 1 &&
          c.aboveUicLine &&
          optimization.parcelToClusterId.has(c.id) &&
          c.id !== severeCoastal?.id
      );
      if (uicCluster) {
        results.push({
          label: `${uicCluster.ahupuaa} · Above UIC Aquifer + Cluster`,
          tag: 'Priority 1',
          cesspool: uicCluster,
        });
      }
    }

    const tightLegacy = dataset.cesspools.find(
      (c) =>
        c.priorityLevel <= 2 &&
        c.lotAreaSqFt != null &&
        c.lotAreaSqFt < 9500 &&
        optimization.parcelToClusterId.has(c.id) &&
        c.id !== severeCoastal?.id &&
        c.id !== nearSewer?.id
    );
    if (tightLegacy) {
      results.push({
        label: `${tightLegacy.ahupuaa} Legacy Lot · Tight-Lot Cluster`,
        tag: `Priority ${tightLegacy.priorityLevel}`,
        cesspool: tightLegacy,
      });
    }

    return results;
  }, [dataset, feasibilityById, optimization.parcelToClusterId]);

  const ahupuaaList = useMemo(() => {
    if (!dataset) return [];
    const counts = dataset.meta.ahupuaaCounts || dataset.meta.townCounts;
    return Object.keys(counts).sort();
  }, [dataset]);

  const handleClearSelection = useCallback(() => {
    setSelectedCesspoolId(null);
    setSelectedClusterId(null);
    setGeocodedPin(null);
    setAddressBanner(null);
    if (dataset) {
      setFlyTarget((prev) => ({
        lon: dataset.meta.center[0],
        lat: dataset.meta.center[1],
        zoom: dataset.meta.zoom,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  }, [dataset]);

  const handleCloseAndReset = useCallback(() => {
    handleClearSelection();
    setPanelOpen(false);
  }, [handleClearSelection]);

  // Allow Escape key to reset & close the right data section when no modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !briefPayload && !aboutOpen && !apiExplorerOpen && panelOpen) {
        handleCloseAndReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [briefPayload, aboutOpen, apiExplorerOpen, panelOpen, handleCloseAndReset]);

  const handleChangeRegion = (nextRegionId: string) => {
    if (nextRegionId === activeRegionId) return;
    setActiveRegionId(nextRegionId);
    setSelectedCesspoolId(null);
    setSelectedClusterId(null);
    setGeocodedPin(null);
    setAddressBanner(null);
    setOptimizerConfig((prev) => ({ ...prev, townFilter: 'ALL' }));
  };

  const handleSelectCesspool = (cp: CesspoolRecord) => {
    setSelectedCesspoolId(cp.id);
    setGeocodedPin(null);
    const clId = optimization.parcelToClusterId.get(cp.id);
    if (clId) setSelectedClusterId(clId);
    setMode('homeowner');
    setPanelOpen(true);
    setFlyTarget((prev) => ({ lon: cp.lon, lat: cp.lat, zoom: 15.8, seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleSelectCluster = (cl: ClusterZone) => {
    setSelectedClusterId(cl.id);
    setMode('planner');
    setPanelOpen(true);
    setFlyTarget((prev) => ({
      lon: cl.centroid[0],
      lat: cl.centroid[1],
      zoom: 14.3,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const handleGeocodeAddress = async (addressQuery: string) => {
    setGeocoding(true);
    try {
      const geo = await geocodeHawaiiAddress(addressQuery);
      if (!geo) {
        setAddressBanner({
          status: 'outside_regions',
          address: addressQuery,
          message:
            'Could not locate that Hawaiʻi street address. Try adding the town or zip code (e.g. "41-665 Kalanianaole Hwy, Waimanalo" or "4-1565 Kuhio Hwy, Kapaa").',
        });
        return;
      }

      const targetRegion = findRegionForCoordinate(geo.lon, geo.lat, regions);
      if (!targetRegion) {
        setGeocodedPin({ lon: geo.lon, lat: geo.lat, label: geo.matchedAddress });
        setAddressBanner({
          status: 'outside_regions',
          address: geo.matchedAddress,
          message:
            'This address falls outside the four main Hawaiian islands covered in the State HCPT dataset (Oʻahu, Kauaʻi, Maui, and Hawaiʻi Island).',
        });
        return;
      }

      if (targetRegion.id !== activeRegionId) {
        pendingGeocodeRef.current = {
          lon: geo.lon,
          lat: geo.lat,
          address: geo.matchedAddress,
        };
        setActiveRegionId(targetRegion.id);
        setOptimizerConfig((prev) => ({ ...prev, townFilter: 'ALL' }));
        return;
      }

      if (dataset) {
        applyAddressMatchOnDataset(geo.lon, geo.lat, geo.matchedAddress, dataset);
      }
    } finally {
      setGeocoding(false);
    }
  };

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#08131a] p-6 text-center text-rose-300">
        <div className="max-w-md space-y-2 rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6">
          <div className="font-semibold text-base">Dataset Load Error</div>
          <p className="text-xs text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[#08131a] text-teal-200">
        <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
        <div className="text-xs tracking-wide text-slate-300">
          Loading Hawaiʻi Statewide GIS layers…
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#08131a]">
      <HeaderBar
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setPanelOpen(true);
          if (nextMode === 'planner' && !selectedClusterId && optimization.clusters[0]) {
            setSelectedClusterId(optimization.clusters[0].id);
          }
        }}
        regions={regions}
        activeRegionId={activeRegionId}
        onChangeRegion={handleChangeRegion}
        cesspools={dataset.cesspools}
        onSelectCesspool={handleSelectCesspool}
        onGeocodeAddress={handleGeocodeAddress}
        geocoding={geocoding}
        onOpenAbout={() => setAboutOpen(true)}
        onOpenApiExplorer={() => setApiExplorerOpen(true)}
      />

      <main className="relative flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        {/* Map Column (with floating loading pill & first-visit welcome toast) */}
        <div className="relative flex flex-1 min-h-0">
          {/* Region Switch Loading Pill */}
          {regionLoading && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 flex items-center gap-2 rounded-full border border-teal-400/40 bg-[#07131c]/95 px-4 py-1.5 text-xs font-medium text-teal-200 shadow-2xl">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
              Loading island GIS layers…
            </div>
          )}

          {/* Interactive MapLibre GL Map */}
          <MapCanvas
            regionId={dataset.meta.regionId}
            hasSewerMains={Boolean(dataset.meta.hasSewerMains)}
            center={dataset.meta.center}
            zoom={dataset.meta.zoom}
            cesspools={dataset.cesspools}
            feasibilityById={feasibilityById}
            optimization={optimization}
            wwtps={dataset.wwtps}
            mode={mode}
            selectedCesspoolId={selectedCesspoolId}
            selectedClusterId={
              mode === 'planner' ? activeCluster?.id ?? null : selectedCesspoolCluster?.id ?? null
            }
            geocodedPin={geocodedPin}
            panelOpen={panelOpen}
            onOpenPanel={() => setPanelOpen(true)}
            onSelectCesspool={handleSelectCesspool}
            onSelectCluster={handleSelectCluster}
            flyTarget={flyTarget}
          />

          {/* Non-blocking First-Visit Welcome Toast */}
          {showWelcomeToast && !selectedCesspoolId && !regionLoading && (
            <div
              role="status"
              className="no-print absolute bottom-[5.5rem] left-3 right-3 sm:right-auto z-20 max-w-md rounded-xl border border-teal-400/35 bg-[#071620]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-start gap-2.5">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-slate-200">
                  <span className="font-semibold text-white">First time here?</span> Search any
                  Hawaiʻi street address or TMK above, or read our plain-English{' '}
                  <a
                    href="/guide/"
                    onClick={dismissWelcomeToast}
                    className="font-semibold text-teal-300 underline underline-offset-2 hover:text-teal-200"
                  >
                    2026 Conversion Guide &amp; FAQ &rarr;
                  </a>
                </div>
                <button
                  type="button"
                  onClick={dismissWelcomeToast}
                  className="-mr-1 -mt-0.5 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                  aria-label="Dismiss welcome tip"
                  title="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Contextual Side Panel */}
        {panelOpen && (
          <aside className="no-print flex h-[48vh] w-full shrink-0 flex-col border-t border-slate-800/90 bg-[#08141c] lg:h-full lg:w-[450px] xl:w-[475px] lg:border-l lg:border-t-0">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-800/90 bg-[#071118]/90 px-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {mode === 'homeowner'
                  ? selectedCesspool
                    ? 'Parcel Conversion Advisor'
                    : 'Homeowner Advisor'
                  : 'County & Cluster Planner'}
              </span>
              <div className="flex items-center gap-1.5">
                {(selectedCesspoolId || selectedClusterId || geocodedPin) && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
                    title="Clear selection and reset map zoom"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseAndReset}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                  title="Close panel & return to default map view (Esc)"
                  aria-label="Close panel and return to default map view"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              {mode === 'homeowner' ? (
            <HomeownerPanel
              regionName={dataset.meta.regionName}
              county={dataset.meta.county}
              totalCesspools={dataset.meta.totalCesspools}
              cesspool={selectedCesspool}
              resolvedAddress={resolvedAddress}
              feasibility={selectedFeasibility}
              cluster={selectedCesspoolCluster}
              household={household}
              onChangeHousehold={setHousehold}
              featuredLots={featuredLots}
              addressBanner={addressBanner}
              onDismissBanner={() => {
                setAddressBanner(null);
                setGeocodedPin(null);
              }}
              onSelectCesspool={handleSelectCesspool}
              onInspectClusterInPlanner={handleSelectCluster}
              onCopyShareLink={() => {
                if (!selectedCesspool) return;
                const url = buildShareUrl({
                  regionId: activeRegionId,
                  mode: 'homeowner',
                  tmk: selectedCesspool.tmk,
                });
                void navigator.clipboard.writeText(url);
              }}
              onOpenBrief={() => {
                if (!selectedCesspool || !selectedFeasibility) return;
                const aid = evaluateFinancialAid(
                  selectedCesspool,
                  household,
                  selectedFeasibility.recommendedIndividual.costMid,
                  Boolean(selectedCesspoolCluster),
                  dataset.meta.county
                );
                const shareUrl = buildShareUrl({
                  regionId: activeRegionId,
                  mode: 'homeowner',
                  tmk: selectedCesspool.tmk,
                });
                setBriefPayload({
                  kind: 'homeowner',
                  regionName: dataset.meta.regionName,
                  shareUrl,
                  streetAddress: selectedCesspool.streetAddress || resolvedAddress,
                  cesspool: selectedCesspool,
                  feasibility: selectedFeasibility,
                  aid,
                  cluster: selectedCesspoolCluster,
                });
              }}
            />
          ) : (
            <PlannerPanel
              regionName={dataset.meta.regionName}
              optimization={optimization}
              config={optimizerConfig}
              onChangeConfig={setOptimizerConfig}
              towns={ahupuaaList}
              selectedCluster={activeCluster}
              onSelectCluster={handleSelectCluster}
              onCopyClusterLink={(cl) => {
                const url = buildShareUrl({
                  regionId: activeRegionId,
                  mode: 'planner',
                  clusterId: cl.id,
                });
                void navigator.clipboard.writeText(url);
              }}
              onOpenClusterBrief={(cl) => {
                const idSet = new Set(cl.parcelIds);
                const shareUrl = buildShareUrl({
                  regionId: activeRegionId,
                  mode: 'planner',
                  clusterId: cl.id,
                });
                setBriefPayload({
                  kind: 'cluster',
                  regionName: dataset.meta.regionName,
                  shareUrl,
                  cluster: cl,
                  members: dataset.cesspools.filter((c) => idSet.has(c.id)),
                });
              }}
              cesspools={dataset.cesspools}
            />
          )}
            </div>
          </aside>
        )}
      </main>

      <BriefModal payload={briefPayload} onClose={() => setBriefPayload(null)} />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} meta={dataset.meta} />
      <ApiExplorerModal
        open={apiExplorerOpen}
        onClose={() => setApiExplorerOpen(false)}
        activeRegionId={activeRegionId}
        activeCenter={dataset.meta.center}
        selectedTmk={selectedCesspool?.tmk ?? null}
      />
    </div>
  );
}
