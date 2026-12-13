import { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Code2,
  Droplets,
  Home,
  Info,
  Loader2,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import type { CesspoolRecord, RegionManifestEntry } from '../types/cesspool';

export type AppMode = 'homeowner' | 'planner';

interface HeaderBarProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  regions: RegionManifestEntry[];
  activeRegionId: string;
  onChangeRegion: (regionId: string) => void;
  cesspools: CesspoolRecord[];
  onSelectCesspool: (cp: CesspoolRecord) => void;
  onGeocodeAddress: (addressQuery: string) => Promise<void>;
  geocoding: boolean;
  onOpenAbout: () => void;
  onOpenApiExplorer: () => void;
}

export function HeaderBar({
  mode,
  onModeChange,
  regions,
  activeRegionId,
  onChangeRegion,
  cesspools,
  onSelectCesspool,
  onGeocodeAddress,
  geocoding,
  onOpenAbout,
  onOpenApiExplorer,
}: HeaderBarProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D/g, '');
    return cesspools
      .filter((c) => {
        if (c.streetAddress && c.streetAddress.toLowerCase().includes(q)) return true;
        if (c.fullAddress && c.fullAddress.toLowerCase().includes(q)) return true;
        if (digits.length >= 3 && c.tmk.includes(digits)) return true;
        if (c.tmkFormatted.toLowerCase().includes(q)) return true;
        if (c.town.toLowerCase().includes(q) || c.ahupuaa.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 7);
  }, [query, cesspools]);

  const handleSubmitAddress = async () => {
    const q = query.trim();
    if (!q) return;
    // If exact TMK match exists in current region, jump straight to it
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 8) {
      const exactTmk = cesspools.find((c) => c.tmk === digits.slice(0, 9));
      if (exactTmk) {
        onSelectCesspool(exactTmk);
        setQuery('');
        setFocused(false);
        return;
      }
    }
    setFocused(false);
    await onGeocodeAddress(q);
  };

  return (
    <header className="no-print relative z-30 shrink-0 border-b border-slate-800/90 bg-[#071118]/95 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-3.5">
        {/* Brand + Island/Region Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400/25 to-cyan-500/15 ring-1 ring-teal-400/35">
            <Droplets className="h-4.5 w-4.5 text-teal-300" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display text-lg sm:text-xl tracking-wide text-slate-50 leading-none shrink-0">
              MakaiMap
            </h1>
            <div className="relative flex items-center min-w-0">
              <MapPin className="pointer-events-none absolute left-2 h-3 w-3 text-teal-300" />
              <select
                aria-label="Select Hawaiʻi Island Region"
                value={activeRegionId}
                onChange={(e) => onChangeRegion(e.target.value)}
                className="rounded-lg border border-teal-500/30 bg-teal-500/10 py-1 pl-6 pr-2 text-[11px] font-semibold text-teal-200 hover:bg-teal-500/15 focus:border-teal-400 focus:outline-none cursor-pointer max-w-[160px] sm:max-w-[235px] truncate"
              >
                {(
                  [
                    ['Honolulu', 'Oʻahu (Honolulu County)'],
                    ['Kauai', 'Kauaʻi County'],
                    ['Maui', 'Maui County'],
                    ['Hawaii', 'Hawaiʻi Island (Hawaiʻi County)'],
                  ] as const
                ).map(([countyKey, groupLabel]) => {
                  const group = regions.filter((r) => r.county === countyKey);
                  if (group.length === 0) return null;
                  return (
                    <optgroup key={countyKey} label={groupLabel} className="bg-[#08151f] text-slate-400">
                      {group.map((r) => (
                        <option key={r.id} value={r.id} className="bg-[#08151f] text-slate-100">
                          {r.shortName} ({r.totalCesspools.toLocaleString()})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Desktop Mode Switcher */}
        <div className="hidden md:flex items-center rounded-xl bg-slate-900/90 p-1 ring-1 ring-slate-700/70 shrink-0">
          <button
            type="button"
            onClick={() => onModeChange('homeowner')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
              mode === 'homeowner'
                ? 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Home className="h-3.5 w-3.5" />
            <span>Homeowner</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('planner')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
              mode === 'planner'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>County &amp; Cluster Planner</span>
          </button>
        </div>

        {/* Street Address / TMK Search + API + Info */}
        <div className="flex items-center gap-1.5 min-w-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitAddress();
            }}
            className="relative hidden sm:block w-52 lg:w-72"
          >
            {geocoding ? (
              <Loader2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-teal-400" />
            ) : (
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            )}
            <input
              type="text"
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 180)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Street address, TMK, or Ahupuaʻa..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900/80 py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-400/60 focus:outline-none focus:ring-1 focus:ring-teal-400/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {focused && query.trim().length > 0 && (
              <div className="absolute right-0 mt-1.5 w-88 max-w-[90vw] overflow-hidden rounded-xl border border-slate-700/90 bg-[#0b1923] shadow-2xl">
                <button
                  type="button"
                  onMouseDown={() => void handleSubmitAddress()}
                  className="flex w-full items-center gap-2 border-b border-slate-800 bg-teal-500/10 px-3 py-2.5 text-left text-xs text-teal-200 hover:bg-teal-500/20 cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      Look up street address: &ldquo;{query.trim()}&rdquo;
                    </div>
                    <div className="text-[10px] text-teal-300/80">
                      Converts any Hawaiʻi address → TMK parcel (switches island automatically)
                    </div>
                  </div>
                </button>

                {matches.length > 0 && (
                  <ul className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto">
                    {matches.map((cp) => (
                      <li key={cp.id}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            onSelectCesspool(cp);
                            setQuery('');
                            setFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-teal-500/10 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 truncate">
                              {cp.streetAddress ? cp.streetAddress : `TMK ${cp.tmkFormatted}`}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              <span className="font-mono-code">TMK {cp.tmkFormatted}</span> · {cp.ahupuaa}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              cp.priorityLevel === 1
                                ? 'bg-rose-500/20 text-rose-300'
                                : cp.priorityLevel === 2
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            P{cp.priorityLevel}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </form>

          <a
            href="/guide/"
            className="flex items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-500/20 transition-colors shrink-0"
            title="Hawaiʻi Cesspool Conversion Guide & FAQ (2026)"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Guide</span>
          </a>

          <button
            type="button"
            onClick={onOpenApiExplorer}
            className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 transition-colors cursor-pointer shrink-0"
            title="Interactive Open Data API Explorer (/api/v1)"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">API</span>
          </button>

          <button
            type="button"
            onClick={onOpenAbout}
            className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2 py-1.5 text-xs text-slate-300 hover:border-teal-500/40 hover:text-teal-200 transition-colors cursor-pointer shrink-0"
            title="Methodology & Official GIS Sources"
          >
            <Info className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Data</span>
          </button>
        </div>
      </div>

      {/* Mobile Bar (< md): Mode Switcher + Compact Address Search */}
      <div className="flex md:hidden items-center gap-2 border-t border-slate-800/80 bg-[#060f16] px-3 py-1.5">
        <div className="flex items-center rounded-lg bg-slate-900 p-0.5 ring-1 ring-slate-700/70 shrink-0">
          <button
            type="button"
            onClick={() => onModeChange('homeowner')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              mode === 'homeowner' ? 'bg-teal-500/20 text-teal-200' : 'text-slate-400'
            }`}
          >
            <Home className="h-3 w-3" />
            Homeowner
          </button>
          <button
            type="button"
            onClick={() => onModeChange('planner')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              mode === 'planner' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
            }`}
          >
            <Building2 className="h-3 w-3" />
            Planner
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitAddress();
          }}
          className="relative flex-1 sm:hidden"
        >
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search address or TMK..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-1 pl-6 pr-2 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-teal-400/60 focus:outline-none"
          />
        </form>
      </div>
    </header>
  );
}
