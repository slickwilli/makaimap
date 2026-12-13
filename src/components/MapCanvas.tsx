import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Layers, Map as MapIcon, Satellite, Compass, ShieldAlert } from 'lucide-react';
import type {
  CesspoolRecord,
  ClusterZone,
  OptimizationSummary,
  ParcelFeasibility,
  WwtpFacility,
} from '../types/cesspool';
import type { AppMode } from './HeaderBar';

export type BasemapId = 'dark' | 'satellite' | 'street';
export type ColorByMode = 'priority' | 'feasibility' | 'cluster';

interface MapCanvasProps {
  regionId: string;
  hasSewerMains: boolean;
  center: [number, number];
  zoom: number;
  cesspools: CesspoolRecord[];
  feasibilityById: Map<string, ParcelFeasibility>;
  optimization: OptimizationSummary;
  wwtps: WwtpFacility[];
  mode: AppMode;
  selectedCesspoolId: string | null;
  selectedClusterId: string | null;
  geocodedPin: { lon: number; lat: number; label: string } | null;
  panelOpen: boolean;
  onOpenPanel: () => void;
  onSelectCesspool: (cp: CesspoolRecord) => void;
  onSelectCluster: (cluster: ClusterZone) => void;
  flyTarget: { lon: number; lat: number; zoom?: number; seq: number } | null;
}

export function MapCanvas({
  regionId,
  hasSewerMains,
  center,
  zoom,
  cesspools,
  feasibilityById,
  optimization,
  wwtps,
  mode,
  selectedCesspoolId,
  selectedClusterId,
  geocodedPin,
  panelOpen,
  onOpenPanel,
  onSelectCesspool,
  onSelectCluster,
  flyTarget,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const sewerLabelPopupRef = useRef<maplibregl.Popup | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const [colorBy, setColorBy] = useState<ColorByMode>('priority');
  const [showClusters, setShowClusters] = useState(true);
  const [showSewerMains, setShowSewerMains] = useState(true);
  const [showParcels, setShowParcels] = useState(true);
  const [showAhupuaa, setShowAhupuaa] = useState(false);

  const callbacksRef = useRef({ onSelectCesspool, onSelectCluster, mode });
  callbacksRef.current = { onSelectCesspool, onSelectCluster, mode };

  const lookupRef = useRef({
    cesspoolById: new Map<string, CesspoolRecord>(),
    clusterById: new Map<string, ClusterZone>(),
  });

  useEffect(() => {
    const cpMap = new Map<string, CesspoolRecord>();
    for (const c of cesspools) cpMap.set(c.id, c);
    const clMap = new Map<string, ClusterZone>();
    for (const cl of optimization.clusters) clMap.set(cl.id, cl);
    lookupRef.current = { cesspoolById: cpMap, clusterById: clMap };
  }, [cesspools, optimization.clusters]);

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center,
      zoom,
      minZoom: 9.5,
      maxZoom: 18,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          'esri-dark': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 15,
            attribution: '© Esri · HERE · Garmin · OSM',
          },
          'esri-dark-labels': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 15,
          },
          'esri-sat': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution: '© Esri World Imagery',
          },
          'esri-street': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution: '© Esri World Street Map',
          },
          ahupuaa: {
            type: 'geojson',
            data: `/data/${regionId}-ahupuaa.geojson`,
          },
          'sewer-mains': {
            type: 'geojson',
            data: hasSewerMains
              ? `/data/${regionId}-sewer-mains.geojson`
              : { type: 'FeatureCollection', features: [] },
          },
          'tmk-parcels': {
            type: 'geojson',
            data: `/data/${regionId}-parcels.geojson`,
          },
          clusters: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'cluster-mst': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          cesspools: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          selected: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'sewer-link': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'geocoded-pin': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          wwtps: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          { id: 'basemap-dark', type: 'raster', source: 'esri-dark', layout: { visibility: 'visible' } },
          { id: 'basemap-dark-labels', type: 'raster', source: 'esri-dark-labels', layout: { visibility: 'visible' } },
          { id: 'basemap-satellite', type: 'raster', source: 'esri-sat', layout: { visibility: 'none' } },
          { id: 'basemap-street', type: 'raster', source: 'esri-street', layout: { visibility: 'none' } },
          {
            id: 'ahupuaa-outline',
            type: 'line',
            source: 'ahupuaa',
            layout: { visibility: 'none' },
            paint: {
              'line-color': '#fcd34d',
              'line-width': 1.5,
              'line-dasharray': [4, 3],
              'line-opacity': 0.55,
            },
          },
          {
            id: 'sewer-mains-line',
            type: 'line',
            source: 'sewer-mains',
            layout: { visibility: 'visible' },
            paint: {
              'line-color': '#c084fc',
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                10.5, 0.9,
                13.5, 1.8,
                16, 3.0,
              ],
              'line-opacity': [
                'interpolate',
                ['linear'],
                ['zoom'],
                10.5, 0.42,
                13.5, 0.72,
                16, 0.9,
              ],
            },
          },
          {
            id: 'tmk-parcels-fill',
            type: 'fill',
            source: 'tmk-parcels',
            minzoom: 12.8,
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': '#2dd4bf',
              'fill-opacity': 0.06,
            },
          },
          {
            id: 'tmk-parcels-outline',
            type: 'line',
            source: 'tmk-parcels',
            minzoom: 12.8,
            layout: { visibility: 'visible' },
            paint: {
              'line-color': '#94a3b8',
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                13, 0.6,
                16, 1.4,
              ],
              'line-opacity': 0.65,
            },
          },
          {
            id: 'selected-parcel-outline',
            type: 'line',
            source: 'tmk-parcels',
            filter: ['==', ['get', 'id'], ''],
            paint: {
              'line-color': '#5eead4',
              'line-width': 3,
              'line-opacity': 0.95,
            },
          },
          {
            id: 'clusters-fill',
            type: 'fill',
            source: 'clusters',
            paint: {
              'fill-color': [
                'case',
                ['==', ['get', 'strategy'], 'sewer_extension'],
                '#38bdf8',
                '#14b8a6',
              ],
              'fill-opacity': [
                'case',
                ['==', ['get', 'selected'], true],
                0.3,
                0.13,
              ],
            },
          },
          {
            id: 'clusters-outline',
            type: 'line',
            source: 'clusters',
            paint: {
              'line-color': [
                'case',
                ['==', ['get', 'selected'], true],
                '#f0fdfa',
                ['==', ['get', 'strategy'], 'sewer_extension'],
                '#38bdf8',
                '#2dd4bf',
              ],
              'line-width': [
                'case',
                ['==', ['get', 'selected'], true],
                2.8,
                1.4,
              ],
              'line-opacity': 0.85,
            },
          },
          {
            id: 'cluster-mst-lines',
            type: 'line',
            source: 'cluster-mst',
            paint: {
              'line-color': '#5eead4',
              'line-width': 2.2,
              'line-dasharray': [2, 1.5],
              'line-opacity': 0.92,
            },
          },
          {
            id: 'cesspools-circle',
            type: 'circle',
            source: 'cesspools',
            paint: {
              'circle-radius': [
                'interpolate',
                ['linear'],
                ['zoom'],
                10.5, 3.2,
                13, 5.2,
                16, 7.6,
              ],
              'circle-color': [
                'match',
                ['get', 'priorityLevel'],
                1, '#fb7185',
                2, '#fbbf24',
                '#38bdf8',
              ],
              'circle-stroke-color': '#061017',
              'circle-stroke-width': 1,
              'circle-opacity': 0.9,
            },
          },
          {
            id: 'wwtps-circle',
            type: 'circle',
            source: 'wwtps',
            paint: {
              'circle-radius': 6.5,
              'circle-color': '#9333ea',
              'circle-stroke-color': '#faf5ff',
              'circle-stroke-width': 1.8,
              'circle-opacity': 0.95,
            },
          },
          {
            id: 'sewer-link-line',
            type: 'line',
            source: 'sewer-link',
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: {
              'line-color': '#f0abfc',
              'line-width': 3,
              'line-dasharray': [2, 1.5],
              'line-opacity': 0.95,
            },
          },
          {
            id: 'sewer-link-target',
            type: 'circle',
            source: 'sewer-link',
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-radius': 6,
              'circle-color': '#e879f9',
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2,
            },
          },
          {
            id: 'selected-halo',
            type: 'circle',
            source: 'selected',
            paint: {
              'circle-radius': 15,
              'circle-color': '#2dd4bf',
              'circle-opacity': 0.25,
              'circle-stroke-color': '#5eead4',
              'circle-stroke-width': 2,
            },
          },
          {
            id: 'selected-dot',
            type: 'circle',
            source: 'selected',
            paint: {
              'circle-radius': 6.5,
              'circle-color': '#ffffff',
              'circle-stroke-color': '#0d9488',
              'circle-stroke-width': 2.5,
            },
          },
          {
            id: 'geocoded-pin-circle',
            type: 'circle',
            source: 'geocoded-pin',
            paint: {
              'circle-radius': 9,
              'circle-color': '#f59e0b',
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2.5,
            },
          },
        ],
      },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    popupRef.current = popup;

    map.on('load', () => {
      setMapReady(true);
    });

    // Hover interactions for cesspools
    map.on('mouseenter', 'cesspools-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features?.[0];
      if (!f || f.geometry.type !== 'Point') return;
      const p = f.properties || {};
      const coords = f.geometry.coordinates as [number, number];
      const prioColor =
        Number(p.priorityLevel) === 1
          ? '#fb7185'
          : Number(p.priorityLevel) === 2
            ? '#fbbf24'
            : '#38bdf8';

      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="font-size:12px;line-height:1.4">
            ${p.streetAddress ? `<div style="font-weight:700;color:#ffffff;margin-bottom:1px">${p.streetAddress}</div>` : ''}
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:3px">
              <strong style="font-family:'JetBrains Mono',monospace;color:#e2e8f0;font-size:11px">TMK ${p.tmkFormatted}</strong>
              <span style="background:${prioColor}25;color:${prioColor};padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700">P${p.priorityLevel}</span>
            </div>
            <div style="color:#94a3b8;font-size:11px">${p.ahupuaa}${p.zoningCode ? ` · ${p.zoningCode}` : ''} · ${p.lotAreaLabel}</div>
            <div style="color:#cbd5e1;font-size:11px;margin-top:2px">${p.sewerLabel !== 'N/A' ? `Sewer main: <strong style="color:#e9d5ff">${p.sewerLabel}</strong>` : `Site: <strong style="color:#e2e8f0">${p.difficulty}</strong>`}${p.clusterName ? ` · <span style="color:#2dd4bf">${p.clusterName}</span>` : ''}</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'cesspools-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    // Hover interactions for WWTPs
    map.on('mouseenter', 'wwtps-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features?.[0];
      if (!f || f.geometry.type !== 'Point') return;
      const p = f.properties || {};
      popup
        .setLngLat(f.geometry.coordinates as [number, number])
        .setHTML(
          `<div style="font-size:11px">
            <div style="color:#d8b4fe;font-weight:700;text-transform:uppercase;font-size:10px">Wastewater Facility (${p.ownerType})</div>
            <div style="color:#f8fafc;font-weight:600;margin-top:2px">${p.name}</div>
          </div>`
        )
        .addTo(map);
    });
    map.on('mouseleave', 'wwtps-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('mouseenter', 'clusters-fill', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'clusters-fill', () => {
      map.getCanvas().style.cursor = '';
    });

    // Click handler: prioritize cesspool dot, then zoomed TMK parcel polygon, then cluster polygon
    map.on('click', (e) => {
      const cpHits = map.queryRenderedFeatures(e.point, { layers: ['cesspools-circle'] });
      if (cpHits.length > 0) {
        const id = cpHits[0].properties?.id;
        const cp = id ? lookupRef.current.cesspoolById.get(String(id)) : undefined;
        if (cp) {
          callbacksRef.current.onSelectCesspool(cp);
          return;
        }
      }

      const parcelHits = map.queryRenderedFeatures(e.point, { layers: ['tmk-parcels-fill'] });
      if (parcelHits.length > 0 && callbacksRef.current.mode === 'homeowner') {
        const id = parcelHits[0].properties?.id;
        const cp = id ? lookupRef.current.cesspoolById.get(String(id)) : undefined;
        if (cp) {
          callbacksRef.current.onSelectCesspool(cp);
          return;
        }
      }

      const clHits = map.queryRenderedFeatures(e.point, { layers: ['clusters-fill'] });
      if (clHits.length > 0) {
        const clId = clHits[0].properties?.id;
        const cl = clId ? lookupRef.current.clusterById.get(String(clId)) : undefined;
        if (cl) {
          callbacksRef.current.onSelectCluster(cl);
        }
      }
    });

    mapRef.current = map;
    return () => {
      popup.remove();
      sewerLabelPopupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dynamically swap region GeoJSON sources & camera when user switches island/region
  const prevRegionRef = useRef(regionId);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (prevRegionRef.current === regionId) return;
    prevRegionRef.current = regionId;

    const parcelsSrc = map.getSource('tmk-parcels') as maplibregl.GeoJSONSource | undefined;
    if (parcelsSrc) parcelsSrc.setData(`/data/${regionId}-parcels.geojson`);

    const ahuSrc = map.getSource('ahupuaa') as maplibregl.GeoJSONSource | undefined;
    if (ahuSrc) ahuSrc.setData(`/data/${regionId}-ahupuaa.geojson`);

    const sewerSrc = map.getSource('sewer-mains') as maplibregl.GeoJSONSource | undefined;
    if (sewerSrc) {
      sewerSrc.setData(
        hasSewerMains
          ? `/data/${regionId}-sewer-mains.geojson`
          : { type: 'FeatureCollection', features: [] }
      );
    }

    map.flyTo({ center, zoom, duration: 950, essential: true });
  }, [regionId, hasSewerMains, center, zoom, mapReady]);

  // Update geocoded address pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('geocoded-pin') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: geocodedPin
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [geocodedPin.lon, geocodedPin.lat] },
              properties: { label: geocodedPin.label },
            },
          ]
        : [],
    });
  }, [geocodedPin, mapReady]);

  // Toggle basemap visibility smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setLayoutProperty('basemap-dark', 'visibility', basemap === 'dark' ? 'visible' : 'none');
    map.setLayoutProperty('basemap-dark-labels', 'visibility', basemap === 'dark' ? 'visible' : 'none');
    map.setLayoutProperty('basemap-satellite', 'visibility', basemap === 'satellite' ? 'visible' : 'none');
    map.setLayoutProperty('basemap-street', 'visibility', basemap === 'street' ? 'visible' : 'none');
  }, [basemap, mapReady]);

  // Toggle overlay visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setLayoutProperty('sewer-mains-line', 'visibility', showSewerMains ? 'visible' : 'none');
    map.setLayoutProperty('wwtps-circle', 'visibility', showSewerMains ? 'visible' : 'none');
    map.setLayoutProperty('tmk-parcels-fill', 'visibility', showParcels ? 'visible' : 'none');
    map.setLayoutProperty('tmk-parcels-outline', 'visibility', showParcels ? 'visible' : 'none');
    map.setLayoutProperty('ahupuaa-outline', 'visibility', showAhupuaa ? 'visible' : 'none');
  }, [showSewerMains, showParcels, showAhupuaa, mapReady]);

  // Update cesspool GeoJSON source
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('cesspools') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    const clusterNameById = new Map<string, string>();
    for (const cl of optimization.clusters) clusterNameById.set(cl.id, cl.name);

    const features = cesspools.map((cp) => {
      const feas = feasibilityById.get(cp.id);
      const clId = optimization.parcelToClusterId.get(cp.id) || '';
      const sewerLabel =
        cp.nearestSewerMainM == null
          ? 'N/A'
          : cp.nearestSewerMainM < 305
            ? `${Math.round(cp.nearestSewerMainM * 3.28084)} ft`
            : `${(cp.nearestSewerMainM / 1000).toFixed(2)} km`;

      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [cp.lon, cp.lat] },
        properties: {
          id: cp.id,
          streetAddress: cp.streetAddress || '',
          tmkFormatted: cp.tmkFormatted,
          town: cp.town,
          ahupuaa: cp.ahupuaa,
          zoningCode: cp.zoningCode || '',
          priorityLevel: cp.priorityLevel,
          difficulty: feas?.overallDifficulty ?? 'standard',
          clustered: clId ? 1 : 0,
          clusterName: clId ? clusterNameById.get(clId) || '' : '',
          lotAreaLabel: cp.lotAreaSqFt ? `${cp.lotAreaSqFt.toLocaleString()} sf` : 'Area N/A',
          sewerLabel,
        },
      };
    });

    src.setData({ type: 'FeatureCollection', features });
  }, [cesspools, feasibilityById, optimization, mapReady]);

  // Update dot color expression when colorBy changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (colorBy === 'priority') {
      map.setPaintProperty('cesspools-circle', 'circle-color', [
        'match',
        ['get', 'priorityLevel'],
        1, '#fb7185',
        2, '#fbbf24',
        '#38bdf8',
      ]);
    } else if (colorBy === 'feasibility') {
      map.setPaintProperty('cesspools-circle', 'circle-color', [
        'match',
        ['get', 'difficulty'],
        'severe', '#f43f5e',
        'constrained', '#f59e0b',
        '#34d399',
      ]);
    } else {
      map.setPaintProperty('cesspools-circle', 'circle-color', [
        'case',
        ['==', ['get', 'clustered'], 1],
        '#2dd4bf',
        '#64748b',
      ]);
    }
  }, [colorBy, mapReady]);

  // Update cluster hull polygons & selected MST pipe network
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const clusterSrc = map.getSource('clusters') as maplibregl.GeoJSONSource | undefined;
    if (clusterSrc) {
      const features = optimization.clusters
        .filter((cl) => cl.hull.length >= 4)
        .map((cl) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Polygon' as const,
            coordinates: [cl.hull],
          },
          properties: {
            id: cl.id,
            name: cl.name,
            strategy: cl.strategy,
            selected: cl.id === selectedClusterId,
          },
        }));
      clusterSrc.setData({ type: 'FeatureCollection', features });
    }

    map.setLayoutProperty('clusters-fill', 'visibility', showClusters ? 'visible' : 'none');
    map.setLayoutProperty('clusters-outline', 'visibility', showClusters ? 'visible' : 'none');

    const mstSrc = map.getSource('cluster-mst') as maplibregl.GeoJSONSource | undefined;
    if (mstSrc) {
      const activeCluster = optimization.clusters.find((c) => c.id === selectedClusterId);
      const mstFeatures =
        showClusters && activeCluster
          ? activeCluster.mstEdges.map((edge) => ({
              type: 'Feature' as const,
              geometry: { type: 'LineString' as const, coordinates: edge },
              properties: {},
            }))
          : [];
      mstSrc.setData({ type: 'FeatureCollection', features: mstFeatures });
    }
  }, [optimization.clusters, selectedClusterId, showClusters, mapReady]);

  // Update WWTP markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('wwtps') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: wwtps.map((w) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [w.lon, w.lat] },
        properties: { name: w.name, ownerType: w.ownerType },
      })),
    });
  }, [wwtps, mapReady]);

  // Update selected cesspool halo, TMK parcel outline, AND visual distance-to-sewer line
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const active = selectedCesspoolId ? cesspools.find((c) => c.id === selectedCesspoolId) : null;

    const src = map.getSource('selected') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: 'FeatureCollection',
        features: active
          ? [
              {
                type: 'Feature' as const,
                geometry: { type: 'Point' as const, coordinates: [active.lon, active.lat] },
                properties: {},
              },
            ]
          : [],
      });
    }
    map.setFilter('selected-parcel-outline', ['==', ['get', 'id'], selectedCesspoolId || '']);

    // Visual measurement line from selected parcel to exact nearest county sewer main (within 1.5 km)
    const linkSrc = map.getSource('sewer-link') as maplibregl.GeoJSONSource | undefined;
    sewerLabelPopupRef.current?.remove();
    sewerLabelPopupRef.current = null;

    if (
      linkSrc &&
      active &&
      showSewerMains &&
      active.nearestSewerLon != null &&
      active.nearestSewerLat != null &&
      active.nearestSewerMainM != null &&
      active.nearestSewerMainM <= 1500
    ) {
      linkSrc.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [active.lon, active.lat],
                [active.nearestSewerLon, active.nearestSewerLat],
              ],
            },
            properties: {},
          },
          {
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [active.nearestSewerLon, active.nearestSewerLat],
            },
            properties: {},
          },
        ],
      });

      const midLon = (active.lon + active.nearestSewerLon) / 2;
      const midLat = (active.lat + active.nearestSewerLat) / 2;
      const distLabel =
        active.nearestSewerMainM < 305
          ? `${Math.round(active.nearestSewerMainM * 3.28084)} ft`
          : `${(active.nearestSewerMainM / 1000).toFixed(2)} km`;
      const diaLabel = active.nearestSewerDiameterIn ? `${active.nearestSewerDiameterIn}″ ` : '';

      sewerLabelPopupRef.current = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 8,
        className: 'sewer-distance-pill',
      })
        .setLngLat([midLon, midLat])
        .setHTML(
          `<div style="font-size:11px;font-weight:700;color:#f5d0fe;white-space:nowrap;font-family:'JetBrains Mono',monospace">${distLabel} to ${diaLabel}Sewer Main</div>`
        )
        .addTo(map);
    } else if (linkSrc) {
      linkSrc.setData({ type: 'FeatureCollection', features: [] });
    }
  }, [selectedCesspoolId, cesspools, showSewerMains, mapReady]);

  // Resize MapLibre smoothly whenever the side panel opens or closes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const raf = requestAnimationFrame(() => map.resize());
    const t = setTimeout(() => map.resize(), 180);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [panelOpen, mapReady]);

  // Smooth flyTo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !flyTarget) return;
    map.flyTo({
      center: [flyTarget.lon, flyTarget.lat],
      zoom: flyTarget.zoom ?? Math.max(map.getZoom(), 14.4),
      duration: 900,
      essential: true,
    });
  }, [flyTarget, mapReady]);

  return (
    <div className="no-print relative flex-1 h-full min-h-[380px] overflow-hidden bg-[#061017]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left Floating Controls */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2 max-w-[calc(100%-60px)]">
        {/* Basemap Switcher */}
        <div className="pointer-events-auto flex items-center rounded-xl border border-slate-700/70 bg-[#07131c]/90 p-1 backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={() => setBasemap('dark')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              basemap === 'dark' ? 'bg-slate-700/90 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="h-3 w-3" />
            Dark
          </button>
          <button
            type="button"
            onClick={() => setBasemap('satellite')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              basemap === 'satellite' ? 'bg-slate-700/90 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Satellite className="h-3 w-3" />
            Satellite
          </button>
          <button
            type="button"
            onClick={() => setBasemap('street')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              basemap === 'street' ? 'bg-slate-700/90 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MapIcon className="h-3 w-3" />
            Streets
          </button>
        </div>

        {/* Color-by Selector */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-700/70 bg-[#07131c]/90 px-2 py-1 backdrop-blur-md shadow-lg">
          <Layers className="h-3.5 w-3.5 text-teal-400 mr-0.5" />
          {(
            [
              ['priority', 'Priority 1–3'],
              ['feasibility', 'HAR 11-62 Site'],
              ['cluster', 'Cluster Fit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setColorBy(id)}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                colorBy === id
                  ? 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Geospatial Layer Toggles */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/70 bg-[#07131c]/90 px-2.5 py-1.5 backdrop-blur-md shadow-lg text-[11px]">
          {hasSewerMains && (
            <>
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={showSewerMains}
                  onChange={(e) => setShowSewerMains(e.target.checked)}
                  className="accent-purple-400 h-3 w-3"
                />
                Sewer Mains
              </label>
              <span className="text-slate-700">|</span>
            </>
          )}
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={showClusters}
              onChange={(e) => setShowClusters(e.target.checked)}
              className="accent-teal-400 h-3 w-3"
            />
            Clusters ({optimization.clusterCount})
          </label>
          <span className="text-slate-700">|</span>
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200" title="Visible when zoomed in (zoom 13+)">
            <input
              type="checkbox"
              checked={showParcels}
              onChange={(e) => setShowParcels(e.target.checked)}
              className="accent-slate-300 h-3 w-3"
            />
            TMK Lots
          </label>
          <span className="text-slate-700">|</span>
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={showAhupuaa}
              onChange={(e) => setShowAhupuaa(e.target.checked)}
              className="accent-amber-300 h-3 w-3"
            />
            Ahupuaʻa
          </label>
        </div>
      </div>

      {/* Floating "Show Panel" pill when right data section is closed */}
      {!panelOpen && (
        <button
          type="button"
          onClick={onOpenPanel}
          className="pointer-events-auto absolute right-14 top-3 z-10 flex items-center gap-1.5 rounded-xl border border-teal-400/45 bg-[#07131c]/95 px-3 py-1.5 text-xs font-semibold text-teal-200 shadow-xl backdrop-blur-md hover:bg-teal-500/20 hover:text-white transition-colors cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5 text-teal-300" />
          {mode === 'homeowner' ? 'Open Advisor' : 'Open Planner'}
        </button>
      )}

      {/* Bottom Floating Row: Legend (left) + Independent Civic Tool Disclaimer (right) */}
      <div className="pointer-events-none absolute bottom-3 inset-x-3 z-10 flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-auto rounded-xl border border-slate-700/70 bg-[#07131c]/90 px-3.5 py-2.5 backdrop-blur-md shadow-xl text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            {colorBy === 'priority' ? (
              <>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  Priority 1 (High)
                </span>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  Priority 2
                </span>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Priority 3
                </span>
              </>
            ) : colorBy === 'feasibility' ? (
              <>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Severe (Off-site/ATU)
                </span>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Constrained
                </span>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Standard Septic OK
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
                  In Cluster Zone
                </span>
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
                  Standalone Parcel
                </span>
              </>
            )}
            <span className="text-slate-600">·</span>
            {hasSewerMains && (
              <span className="flex items-center gap-1.5 text-purple-200">
                <span className="h-0.5 w-4 rounded bg-purple-400" />
                County Sewer Main
              </span>
            )}
            <span className="flex items-center gap-1.5 text-teal-200">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-400/35 ring-1 ring-teal-300" />
              Cluster Zone
            </span>
          </div>
          <div className="mt-1 text-[10px] text-slate-400">
            {mode === 'homeowner'
              ? 'Zoom in for exact TMK lot lines · Click any parcel for HAR 11-62 rules & 2026 aid'
              : 'Click any shaded cluster polygon to inspect MST piping, sewer distance & ROI'}
          </div>
        </div>

        {/* Independent / Non-Government Disclaimer Pill */}
        <div className="pointer-events-auto max-w-sm rounded-xl border border-amber-500/30 bg-[#07131c]/90 px-3 py-2 backdrop-blur-md shadow-xl text-[10px] leading-snug">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>Independent Civic Tool · Not an Official Government Site</span>
            </div>
          </div>
          <div className="mt-0.5 text-slate-400">
            Not affiliated with the State of Hawaiʻi, DOH, or County agencies. Public GIS data for preliminary planning only ·{' '}
            <a
              href="/guide/"
              className="text-teal-300 hover:text-teal-200 underline underline-offset-2"
            >
              Guide &amp; FAQ
            </a>
            {' · '}
            <a
              href="/api/v1"
              target="_blank"
              rel="noreferrer"
              className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
            >
              Open API
            </a>
            {' · '}
            <a
              href="https://github.com/slickwilli/makaimap"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-white underline underline-offset-2"
            >
              GitHub
            </a>
            {' · '}
            <a
              href={`mailto:feedback@makaimap.org?subject=${encodeURIComponent('MakaiMap Feedback / Data Correction')}&body=${encodeURIComponent(`Hi MakaiMap,\n\nLink: ${typeof window !== 'undefined' ? window.location.href : 'https://makaimap.org'}\n\nNote:\n`)}`}
              className="text-teal-300 hover:text-teal-200 underline underline-offset-2"
            >
              Flag data / feedback
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
