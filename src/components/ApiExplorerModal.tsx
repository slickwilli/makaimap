import { useEffect, useMemo, useState } from 'react';
import { Check, Code2, Copy, ExternalLink, Loader2, Play, Terminal, X } from 'lucide-react';

interface ApiExplorerModalProps {
  open: boolean;
  onClose: () => void;
  activeRegionId: string;
  activeCenter: [number, number];
  selectedTmk: string | null;
}

type EndpointKey = 'parcel' | 'lookup' | 'clusters' | 'nearby' | 'overview';

export function ApiExplorerModal({
  open,
  onClose,
  activeRegionId,
  activeCenter,
  selectedTmk,
}: ApiExplorerModalProps) {
  const [endpoint, setEndpoint] = useState<EndpointKey>('parcel');
  const [tmk, setTmk] = useState(selectedTmk || '141016018');
  const [income, setIncome] = useState('95000');
  const [householdSize, setHouseholdSize] = useState('3');
  const [address, setAddress] = useState('41-738 Kalanianaole Hwy, Waimanalo');
  const [region, setRegion] = useState(activeRegionId);
  const [format, setFormat] = useState<'json' | 'geojson' | 'csv'>('json');
  const [limit, setLimit] = useState('5');
  const [lat, setLat] = useState(String(activeCenter[1]));
  const [lon, setLon] = useState(String(activeCenter[0]));
  const [radius, setRadius] = useState('600');

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Sync defaults when modal opens
  useEffect(() => {
    if (!open) return;
    if (selectedTmk) setTmk(selectedTmk);
    setRegion(activeRegionId);
    setLat(activeCenter[1].toFixed(4));
    setLon(activeCenter[0].toFixed(4));
  }, [open, selectedTmk, activeRegionId, activeCenter]);

  const apiBase = useMemo(() => {
    if (typeof window === 'undefined') return 'https://makaimap.org';
    const host = window.location.hostname;
    // In local Vite dev (no Worker attached), hit live CORS-enabled makaimap.org
    if (host === 'localhost' || host === '127.0.0.1') return 'https://makaimap.org';
    return window.location.origin;
  }, []);

  const requestPath = useMemo(() => {
    const params = new URLSearchParams();
    if (endpoint === 'overview') return '/api/v1/overview';
    if (endpoint === 'parcel') {
      params.set('tmk', tmk.trim() || '141016018');
      if (income.trim()) params.set('income', income.trim());
      if (householdSize.trim()) params.set('householdSize', householdSize.trim());
      return `/api/v1/parcel?${params.toString()}`;
    }
    if (endpoint === 'lookup') {
      params.set('address', address.trim() || '41-738 Kalanianaole Hwy, Waimanalo');
      if (income.trim()) params.set('income', income.trim());
      return `/api/v1/lookup?${params.toString()}`;
    }
    if (endpoint === 'clusters') {
      params.set('region', region);
      params.set('limit', limit || '5');
      if (format !== 'json') params.set('format', format);
      return `/api/v1/clusters?${params.toString()}`;
    }
    params.set('lat', lat);
    params.set('lon', lon);
    params.set('radius', radius || '600');
    params.set('limit', limit || '5');
    if (format === 'geojson') params.set('format', 'geojson');
    return `/api/v1/nearby?${params.toString()}`;
  }, [endpoint, tmk, income, householdSize, address, region, format, limit, lat, lon, radius]);

  const fullUrl = `${apiBase}${requestPath}`;
  const displayUrl = `https://makaimap.org${requestPath}`;
  const curlCommand = `curl -sS "${displayUrl}"`;

  const runQuery = async () => {
    setLoading(true);
    setStatus(null);
    setElapsedMs(null);
    const t0 = performance.now();
    try {
      const res = await fetch(fullUrl);
      const ms = Math.round(performance.now() - t0);
      setStatus(res.status);
      setElapsedMs(ms);
      const text = await res.text();
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('json')) {
        try {
          setResponseBody(JSON.stringify(JSON.parse(text), null, 2));
        } catch {
          setResponseBody(text);
        }
      } else {
        setResponseBody(text);
      }
    } catch (err) {
      setStatus(0);
      setResponseBody(`Network error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !responseBody) {
      void runQuery();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#081620] text-slate-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#071118] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-400/35">
              <Code2 className="h-4 w-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                MakaiMap Open Data API Explorer <span className="text-cyan-300 font-mono-code">v1</span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Free · CORS-enabled · All 82,141 Hawaiʻi cesspools · JSON / GeoJSON / CSV
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`${apiBase}/api/v1?spec=openapi`}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-teal-300 hover:border-teal-400/50"
            >
              OpenAPI 3.1 <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Close API Explorer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-5 space-y-4">
          {/* Endpoint Selector Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['parcel', '/parcel (TMK)'],
                ['lookup', '/lookup (Address)'],
                ['clusters', '/clusters'],
                ['nearby', '/nearby (Radius)'],
                ['overview', '/overview (Statewide)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setEndpoint(key);
                  if (key === 'nearby' && format === 'csv') setFormat('json');
                }}
                className={`rounded-lg px-2.5 py-1.5 font-mono-code text-[11px] font-semibold transition-all cursor-pointer ${
                  endpoint === key
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                    : 'bg-slate-900 text-slate-400 ring-1 ring-slate-800 hover:text-slate-200'
                }`}
              >
                GET {label}
              </button>
            ))}
          </div>

          {/* Dynamic Parameter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
            {endpoint === 'parcel' && (
              <>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">TMK (9-digit)</span>
                  <input
                    value={tmk}
                    onChange={(e) => setTmk(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Income (USD)</span>
                  <input
                    value={income}
                    onChange={(e) => setIncome(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Household Size</span>
                  <input
                    value={householdSize}
                    onChange={(e) => setHouseholdSize(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              </>
            )}

            {endpoint === 'lookup' && (
              <>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Hawaiʻi Street Address</span>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Income (optional)</span>
                  <input
                    value={income}
                    onChange={(e) => setIncome(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              </>
            )}

            {endpoint === 'clusters' && (
              <>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Region ID</span>
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Format</span>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as 'json' | 'geojson' | 'csv')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="json">json</option>
                    <option value="geojson">geojson</option>
                    <option value="csv">csv</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Limit</span>
                  <input
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              </>
            )}

            {endpoint === 'nearby' && (
              <>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Latitude / Longitude</span>
                  <div className="flex gap-1.5">
                    <input
                      value={lat}
                      onChange={(e) => setLat(e.target.value)}
                      className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                    />
                    <input
                      value={lon}
                      onChange={(e) => setLon(e.target.value)}
                      className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Radius (meters)</span>
                  <input
                    value={radius}
                    onChange={(e) => setRadius(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-code text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Format</span>
                  <select
                    value={format === 'csv' ? 'json' : format}
                    onChange={(e) => setFormat(e.target.value as 'json' | 'geojson')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="json">json</option>
                    <option value="geojson">geojson</option>
                  </select>
                </label>
              </>
            )}

            {endpoint === 'overview' && (
              <div className="sm:col-span-3 text-xs text-slate-300">
                No parameters required — returns statewide, county, region, and Ahupuaʻa summary totals across all 82,141 mapped cesspools.
              </div>
            )}
          </div>

          {/* URL Bar + Run / Copy curl */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono-code text-[11px] text-teal-200 overflow-x-auto">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="whitespace-nowrap">{displayUrl}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void runQuery()}
                disabled={loading}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                Run Live
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(curlCommand);
                  setCopiedCurl(true);
                  setTimeout(() => setCopiedCurl(false), 1800);
                }}
                className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
              >
                {copiedCurl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCurl ? 'Copied' : 'Copy curl'}
              </button>
              <a
                href={fullUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-teal-400/50 hover:text-teal-200"
                title="Open raw response in new tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Live Response Output */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#050d13]">
            <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/70 px-3.5 py-1.5 text-[11px]">
              <span className="font-semibold text-slate-300">Live Edge Response</span>
              <div className="flex items-center gap-2 font-mono-code">
                {status != null && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      status >= 200 && status < 300
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    HTTP {status}
                  </span>
                )}
                {elapsedMs != null && <span className="text-slate-400">{elapsedMs} ms</span>}
              </div>
            </div>
            <pre className="max-h-72 overflow-auto custom-scroll p-3.5 font-mono-code text-[11px] leading-relaxed text-slate-200">
              {loading ? 'Fetching from Cloudflare edge...' : responseBody || 'Click "Run Live" to test this endpoint.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
