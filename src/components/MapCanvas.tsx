import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GPUInitializationError,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type ErrorEvent,
  type GeoJSONSource,
  type MapLayerMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, Geometry, Point, Position } from 'geojson';

setWorkerUrl(maplibreWorkerUrl);

import { AGENCY_TYPE_MAP } from '../../shared/fsc.js';
import { US_STATES } from '../../shared/states.js';
import type {
  AgencyMapPoint,
  CountyGeoProperties,
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  EquipmentMapResponse,
  MetricKey,
} from '../../shared/types.js';
import {
  buildAgencyBubbleColorExpression,
  buildChoroplethExpression,
  buildExtrusionHeightExpression,
  getActiveMetricStops,
  getActivePropertyName,
  getColorForValue,
  METRIC_DEFINITIONS,
  type ThemeMode,
} from '../lib/colorScales.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
} from '../lib/format.js';
import { parseUsAtlasTopoJson, REGION_BOUNDS, type ParsedUsAtlas } from '../lib/geo.js';
import { fetchCountyTopoJson } from '../lib/api.js';
import { isMobileViewport } from '../lib/useIsMobile.js';
import type { MapRenderMode } from '../lib/urlState.js';

export interface MapFlyToRequest {
  bounds: [[number, number], [number, number]];
  maxZoom?: number;
  nonce: number;
}

interface MapCanvasProps {
  lens: DatasetLens;
  metric: MetricKey;
  category: EquipmentCategory | 'all';
  demil: DemilFilter;
  yearMin: number | null;
  yearMax: number | null;
  gearMap: EquipmentMapResponse | null;
  bubbles: boolean;
  agencyPoints: AgencyMapPoint[];
  selectedFips: string | null;
  selectedAgencyId: number | null;
  onSelectCounty: (fips: string) => void;
  onSelectAgency: (id: number) => void;
  theme: ThemeMode;
  mode: MapRenderMode;
  basemapEnabled: boolean;
  flyToRequest: MapFlyToRequest | null;
  zoomSignal: { delta: number; nonce: number } | null;
  onWebglStateChange: (active: boolean) => void;
}

type HoverState =
  | {
      kind: 'county';
      x: number;
      y: number;
      props: CountyGeoProperties & Record<string, unknown>;
    }
  | {
      kind: 'agency';
      x: number;
      y: number;
      point: AgencyMapPoint;
    };

const SKIP_LOW_ZOOM_STATES = new Set(['DC', 'RI', 'DE', 'CT', 'NJ', 'MD', 'MA', 'HI', 'PR']);

function getPaletteColors(theme: ThemeMode) {
  return theme === 'dark'
    ? {
        ocean: '#0b0d10',
        graticule: 'rgba(237, 235, 230, 0.05)',
        countyBorder: 'rgba(237, 235, 230, 0.14)',
        stateBorder: 'rgba(237, 235, 230, 0.45)',
        nationBorder: 'rgba(237, 235, 230, 0.30)',
        hoverStroke: '#ffffff',
        selectedStroke: '#ff8a4c',
        bubbleStroke: '#111317',
      }
    : {
        ocean: '#eae7df',
        graticule: 'rgba(24, 24, 27, 0.06)',
        countyBorder: 'rgba(24, 24, 27, 0.18)',
        stateBorder: 'rgba(24, 24, 27, 0.50)',
        nationBorder: 'rgba(24, 24, 27, 0.35)',
        hoverStroke: '#18181b',
        selectedStroke: '#9e2a2b',
        bubbleStroke: '#ffffff',
      };
}

/** Space the metrics row and Filters/zoom row take at the top of the phone map. */
const MOBILE_OVERLAY_HEIGHT = 124;

function getMapPadding(hasDrawer: boolean) {
  if (isMobileViewport()) {
    const timelineHeight = document.getElementById('timeline-dock')?.offsetHeight ?? 0;
    const bottom = hasDrawer ? 120 : timelineHeight + 16;
    return { top: MOBILE_OVERLAY_HEIGHT, left: 12, right: 12, bottom };
  }
  return { top: 176, left: 36, right: hasDrawer ? 472 : 24, bottom: 44 };
}

function buildCountyFeaturesWithFilter(
  atlas: ParsedUsAtlas,
  gearMap: EquipmentMapResponse | null,
  hasDynamicFilter: boolean,
): FeatureCollection<Geometry, CountyGeoProperties & Record<string, unknown>> {
  if (!hasDynamicFilter || !gearMap) {
    return atlas.counties;
  }

  return {
    type: 'FeatureCollection',
    features: atlas.counties.features.map((feat) => {
      const fips = feat.properties.fips;
      const match = gearMap.matches[fips];
      const hh = feat.properties.hh;
      const pop = feat.properties.pop;
      const cost = match?.cost ?? 0;
      return {
        ...feat,
        properties: {
          ...feat.properties,
          c_active: cost,
          q_active: match?.qty ?? 0,
          i_active: match?.items ?? 0,
          cph_active: hh && hh > 0 ? Number((cost / hh).toFixed(2)) : 0,
          cpc_active: pop && pop > 0 ? Number((cost / pop).toFixed(2)) : 0,
        },
      };
    }),
  };
}

function buildAgencyGeoJson(points: AgencyMapPoint[]): FeatureCollection<Point, AgencyMapPoint> {
  return {
    type: 'FeatureCollection',
    features: points.map((pt) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [pt.lng, pt.lat],
      },
      properties: { ...pt },
    })),
  };
}

function projectToSvg(lng: number, lat: number): [number, number] {
  const x = ((lng + 125.5) / 59) * 960 + 20;
  const y = ((50 - lat) / 26) * 520 + 20;
  return [x, y];
}

function ringToPath(ring: Position[]): string {
  if (ring.length === 0) return '';
  return (
    ring
      .map((pt, idx) => {
        const [x, y] = projectToSvg(pt[0], pt[1]);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join('') + 'Z'
  );
}

function geometryToSvgPath(geometry: Geometry): string {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.map(ringToPath).join('');
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((poly) => poly.map(ringToPath).join('')).join('');
  }
  return '';
}

function SvgFallbackMap({
  counties,
  propName,
  stops,
  theme,
  selectedFips,
  onSelectCounty,
  onHover,
}: {
  counties: FeatureCollection<Geometry, CountyGeoProperties & Record<string, unknown>>;
  propName: string;
  stops: [number, number, number, number, number];
  theme: ThemeMode;
  selectedFips: string | null;
  onSelectCounty: (fips: string) => void;
  onHover: (hover: HoverState | null) => void;
}) {
  const palette = getPaletteColors(theme);
  const paths = useMemo(() => {
    return counties.features
      .filter(
        (f) => f.properties.state !== 'AK' && f.properties.state !== 'HI' && f.properties.state !== 'PR',
      )
      .map((f) => ({
        fips: f.properties.fips,
        props: f.properties,
        d: geometryToSvgPath(f.geometry),
      }));
  }, [counties]);

  return (
    <svg
      className="svg-fallback-map"
      viewBox="0 0 1000 560"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="United States 1033 Program County Choropleth Map"
    >
      <rect width="1000" height="560" fill={palette.ocean} />
      <g>
        {paths.map((item) => {
          const val = Number(item.props[propName] ?? 0);
          const fill = getColorForValue(val, stops, theme);
          const isSelected = item.fips === selectedFips;
          return (
            <path
              key={item.fips}
              d={item.d}
              fill={fill}
              stroke={isSelected ? palette.selectedStroke : palette.countyBorder}
              strokeWidth={isSelected ? 1.8 : 0.45}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectCounty(item.fips)}
              onMouseMove={(e) =>
                onHover({ kind: 'county', x: e.clientX, y: e.clientY, props: item.props })
              }
              onMouseLeave={() => onHover(null)}
            />
          );
        })}
      </g>
    </svg>
  );
}

export function MapCanvas({
  lens,
  metric,
  category,
  demil,
  yearMin,
  yearMax,
  gearMap,
  bubbles,
  agencyPoints,
  selectedFips,
  selectedAgencyId,
  onSelectCounty,
  onSelectAgency,
  theme,
  mode,
  basemapEnabled,
  flyToRequest,
  zoomSignal,
  onWebglStateChange,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Array<{ code: string; marker: Marker }>>([]);
  const hoveredFipsRef = useRef<string | null>(null);

  const onSelectCountyRef = useRef(onSelectCounty);
  onSelectCountyRef.current = onSelectCounty;
  const onSelectAgencyRef = useRef(onSelectAgency);
  onSelectAgencyRef.current = onSelectAgency;
  const bubblesVisibleRef = useRef(false);
  bubblesVisibleRef.current = bubbles && lens === 'active_2026';

  const [atlas, setAtlas] = useState<ParsedUsAtlas | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [useSvgFallback, setUseSvgFallback] = useState(false);
  const [hoverState, setHoverState] = useState<HoverState | null>(null);

  const isHist = lens === 'historical_2014';
  const hasDynamicFilter = Boolean(
    gearMap &&
      (gearMap.query ||
        (!isHist && (gearMap.demil !== 'all' || gearMap.yearMin !== null || gearMap.yearMax !== null))),
  );

  const propName = getActivePropertyName(metric, category, hasDynamicFilter, lens);
  const stops = getActiveMetricStops(metric, category, hasDynamicFilter);

  const filteredCounties = useMemo(() => {
    if (!atlas) return null;
    return buildCountyFeaturesWithFilter(atlas, gearMap, hasDynamicFilter);
  }, [atlas, gearMap, hasDynamicFilter]);

  const agencyGeoJson = useMemo(() => buildAgencyGeoJson(agencyPoints), [agencyPoints]);

  // 1. Load & parse TopoJSON once
  useEffect(() => {
    const controller = new AbortController();
    fetchCountyTopoJson(controller.signal)
      .then((raw) => {
        setAtlas(parseUsAtlasTopoJson(raw));
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setLoadError((err as Error).message || 'Failed to load county geometry.');
        }
      });
    return () => controller.abort();
  }, []);

  // 2. Initialize MapLibre GL map once atlas is loaded
  useEffect(() => {
    if (!atlas || !containerRef.current || useSvgFallback) return;

    const palette = getPaletteColors(theme);
    const initialFillExpr = buildChoroplethExpression(propName, stops, theme);
    const initialHeightExpr = buildExtrusionHeightExpression(propName, stops);
    const initialBubbleColor = buildAgencyBubbleColorExpression(theme);

    const style: StyleSpecification = {
      version: 8,
      sources: {
        graticule: {
          type: 'geojson',
          data: atlas.graticule,
        },
        'carto-light': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png',
            'https://b.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png',
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors, © CARTO',
        },
        'carto-dark': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png',
            'https://b.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png',
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors, © CARTO',
        },
        counties: {
          type: 'geojson',
          data: atlas.counties,
          promoteId: 'fips',
        },
        states: {
          type: 'geojson',
          data: atlas.statesMesh,
        },
        nation: {
          type: 'geojson',
          data: atlas.nationMesh,
        },
        agencies: {
          type: 'geojson',
          data: agencyGeoJson,
        },
      },
      layers: [
        {
          id: 'bg-ocean',
          type: 'background',
          paint: {
            'background-color': palette.ocean,
          },
        },
        {
          id: 'basemap-light',
          type: 'raster',
          source: 'carto-light',
          layout: {
            visibility: basemapEnabled && theme === 'light' ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': 0.55,
          },
        },
        {
          id: 'basemap-dark',
          type: 'raster',
          source: 'carto-dark',
          layout: {
            visibility: basemapEnabled && theme === 'dark' ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': 0.55,
          },
        },
        {
          id: 'graticule-lines',
          type: 'line',
          source: 'graticule',
          paint: {
            'line-color': palette.graticule,
            'line-width': 1,
          },
        },
        {
          id: 'counties-fill',
          type: 'fill',
          source: 'counties',
          layout: {
            visibility: mode === '2d' ? 'visible' : 'none',
          },
          paint: {
            'fill-color': initialFillExpr,
            'fill-opacity': basemapEnabled ? 0.68 : 0.94,
          },
        },
        {
          id: 'counties-extrusion',
          type: 'fill-extrusion',
          source: 'counties',
          layout: {
            visibility: mode === '3d' ? 'visible' : 'none',
          },
          paint: {
            'fill-extrusion-color': initialFillExpr,
            'fill-extrusion-height': initialHeightExpr,
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.92,
          },
        },
        {
          id: 'counties-border',
          type: 'line',
          source: 'counties',
          paint: {
            'line-color': palette.countyBorder,
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.35, 6, 0.65, 9, 1.0],
          },
        },
        {
          id: 'states-border',
          type: 'line',
          source: 'states',
          paint: {
            'line-color': palette.stateBorder,
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.9, 7, 1.5],
          },
        },
        {
          id: 'nation-border',
          type: 'line',
          source: 'nation',
          paint: {
            'line-color': palette.nationBorder,
            'line-width': 1.2,
          },
        },
        {
          id: 'county-hover',
          type: 'line',
          source: 'counties',
          paint: {
            'line-color': palette.hoverStroke,
            'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.1, 0],
          },
        },
        {
          id: 'county-selected',
          type: 'line',
          source: 'counties',
          filter: ['==', ['get', 'fips'], selectedFips ?? ''],
          paint: {
            'line-color': palette.selectedStroke,
            'line-width': 2.6,
          },
        },
        {
          id: 'agency-bubbles',
          type: 'circle',
          source: 'agencies',
          layout: {
            visibility: bubbles && lens === 'active_2026' ? 'visible' : 'none',
          },
          paint: {
            'circle-color': initialBubbleColor,
            'circle-opacity': 0.82,
            'circle-stroke-color': palette.bubbleStroke,
            'circle-stroke-width': 0.9,
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['sqrt', ['max', ['coalesce', ['get', 'cost'], 0], 100]],
              10,
              3.5,
              100,
              5.5,
              500,
              8,
              1500,
              11,
              4500,
              15,
            ],
          },
        },
        {
          id: 'agency-bubble-selected',
          type: 'circle',
          source: 'agencies',
          filter: ['==', ['get', 'id'], selectedAgencyId ?? -1],
          layout: {
            visibility: bubbles && lens === 'active_2026' ? 'visible' : 'none',
          },
          paint: {
            'circle-color': 'rgba(0,0,0,0)',
            'circle-stroke-color': palette.selectedStroke,
            'circle-stroke-width': 3,
            'circle-radius': 13,
          },
        },
      ],
    };

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style,
        bounds: REGION_BOUNDS.CONUS,
        fitBoundsOptions: {
          padding: getMapPadding(Boolean(selectedFips || selectedAgencyId)),
        },
        pitch: mode === '3d' ? 48 : 0,
        bearing: mode === '3d' ? -8 : 0,
        // The lower 48 only fit a phone's width below zoom 2.2.
        minZoom: isMobileViewport() ? 1.4 : 2.2,
        maxZoom: 12,
        attributionControl: false,
      });
    } catch {
      setUseSvgFallback(true);
      onWebglStateChange(false);
      return;
    }

    mapRef.current = map;
    onWebglStateChange(true);

    const handleWebglError = () => {
      setUseSvgFallback(true);
      onWebglStateChange(false);
    };

    map.on('error', (evt: ErrorEvent) => {
      if (
        evt.error instanceof GPUInitializationError ||
        /webgl|context/i.test(String(evt.error?.message ?? ''))
      ) {
        handleWebglError();
        return;
      }
      if (evt.error && /tile|basemaps\.cartocdn/i.test(String(evt.error.message))) {
        return;
      }
    });

    const markers: Array<{ code: string; marker: Marker }> = [];

    map.on('load', () => {
      for (const st of US_STATES.filter((item) => item.hasCountyPolygons !== false)) {
        const el = document.createElement('div');
        el.className = 'state-marker-label';
        el.textContent = st.code;
        const marker = new Marker({ element: el, anchor: 'center' })
          .setLngLat(st.labelCoord)
          .addTo(map);
        markers.push({ code: st.code, marker });
      }
      markersRef.current = markers;

      const updateMarkerVisibility = () => {
        const z = map.getZoom();
        for (const item of markers) {
          const el = item.marker.getElement();
          const pt = map.project(item.marker.getLngLat());
          const behindTopOverlay = pt.y < (isMobileViewport() ? MOBILE_OVERLAY_HEIGHT : 165);
          if (
            behindTopOverlay ||
            z > 7.4 ||
            (SKIP_LOW_ZOOM_STATES.has(item.code) && z < 5.0)
          ) {
            el.style.display = 'none';
          } else {
            el.style.display = 'block';
          }
        }
      };

      updateMarkerVisibility();
      map.on('zoom', updateMarkerVisibility);
      map.on('move', updateMarkerVisibility);
      setMapReady(true);
    });

    const handleAgencyMouseMove = (e: MapLayerMouseEvent) => {
      const feat = e.features?.[0] as Feature<Point, AgencyMapPoint> | undefined;
      if (!feat) return;
      if (hoveredFipsRef.current) {
        map.setFeatureState({ source: 'counties', id: hoveredFipsRef.current }, { hover: false });
        hoveredFipsRef.current = null;
      }
      map.getCanvas().style.cursor = 'pointer';
      setHoverState({
        kind: 'agency',
        x: e.originalEvent.clientX,
        y: e.originalEvent.clientY,
        point: feat.properties,
      });
    };

    const handleAgencyMouseLeave = () => {
      map.getCanvas().style.cursor = '';
      setHoverState(null);
    };

    const handleAgencyClick = (e: MapLayerMouseEvent) => {
      const feat = e.features?.[0] as Feature<Point, AgencyMapPoint> | undefined;
      if (feat?.properties?.id) {
        onSelectAgencyRef.current(Number(feat.properties.id));
      }
    };

    const handleMouseMove = (e: MapLayerMouseEvent) => {
      if (bubblesVisibleRef.current) {
        const bubbleHits = map.queryRenderedFeatures(e.point, { layers: ['agency-bubbles'] });
        if (bubbleHits.length > 0) return;
      }

      const feat = e.features?.[0] as
        | (Feature<Geometry, CountyGeoProperties & Record<string, unknown>>)
        | undefined;
      if (!feat) return;

      const fips = feat.properties.fips;
      if (hoveredFipsRef.current && hoveredFipsRef.current !== fips) {
        map.setFeatureState({ source: 'counties', id: hoveredFipsRef.current }, { hover: false });
      }
      hoveredFipsRef.current = fips;
      map.setFeatureState({ source: 'counties', id: fips }, { hover: true });
      map.getCanvas().style.cursor = 'pointer';

      setHoverState({
        kind: 'county',
        x: e.originalEvent.clientX,
        y: e.originalEvent.clientY,
        props: feat.properties,
      });
    };

    const handleMouseLeave = () => {
      if (hoveredFipsRef.current) {
        map.setFeatureState({ source: 'counties', id: hoveredFipsRef.current }, { hover: false });
        hoveredFipsRef.current = null;
      }
      map.getCanvas().style.cursor = '';
      setHoverState((prev) => (prev?.kind === 'county' ? null : prev));
    };

    const handleClick = (e: MapLayerMouseEvent) => {
      if (bubblesVisibleRef.current) {
        const bubbleHits = map.queryRenderedFeatures(e.point, { layers: ['agency-bubbles'] });
        if (bubbleHits.length > 0) return;
      }
      const feat = e.features?.[0] as Feature<Geometry, CountyGeoProperties> | undefined;
      if (feat?.properties?.fips) {
        onSelectCountyRef.current(feat.properties.fips);
      }
    };

    map.on('mousemove', 'agency-bubbles', handleAgencyMouseMove);
    map.on('mouseleave', 'agency-bubbles', handleAgencyMouseLeave);
    map.on('click', 'agency-bubbles', handleAgencyClick);

    map.on('mousemove', 'counties-fill', handleMouseMove);
    map.on('mousemove', 'counties-extrusion', handleMouseMove);
    map.on('mouseleave', 'counties-fill', handleMouseLeave);
    map.on('mouseleave', 'counties-extrusion', handleMouseLeave);
    map.on('click', 'counties-fill', handleClick);
    map.on('click', 'counties-extrusion', handleClick);

    return () => {
      setMapReady(false);
      hoveredFipsRef.current = null;
      for (const m of markers) {
        m.marker.remove();
      }
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [atlas, useSvgFallback]);

  // 3. Push filtered GeoJSON when equipment/DEMIL/year filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !filteredCounties) return;
    const src = map.getSource('counties') as GeoJSONSource | undefined;
    if (src) {
      src.setData(filteredCounties);
    }
  }, [filteredCounties, mapReady]);

  // 4. Push agency bubble points & toggle visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('agencies') as GeoJSONSource | undefined;
    if (src) {
      src.setData(agencyGeoJson);
    }
    const vis = bubbles && lens === 'active_2026' ? 'visible' : 'none';
    map.setLayoutProperty('agency-bubbles', 'visibility', vis);
    map.setLayoutProperty('agency-bubble-selected', 'visibility', vis);
  }, [agencyGeoJson, bubbles, lens, mapReady]);

  // 5. Update paint & theme dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const palette = getPaletteColors(theme);
    const fillExpr = buildChoroplethExpression(propName, stops, theme);
    const heightExpr = buildExtrusionHeightExpression(propName, stops);
    const bubbleColorExpr = buildAgencyBubbleColorExpression(theme);

    map.setPaintProperty('bg-ocean', 'background-color', palette.ocean);
    map.setPaintProperty('graticule-lines', 'line-color', palette.graticule);
    map.setPaintProperty('counties-border', 'line-color', palette.countyBorder);
    map.setPaintProperty('states-border', 'line-color', palette.stateBorder);
    map.setPaintProperty('nation-border', 'line-color', palette.nationBorder);
    map.setPaintProperty('county-hover', 'line-color', palette.hoverStroke);
    map.setPaintProperty('county-selected', 'line-color', palette.selectedStroke);

    map.setPaintProperty('counties-fill', 'fill-color', fillExpr);
    map.setPaintProperty('counties-fill', 'fill-opacity', basemapEnabled ? 0.68 : 0.94);

    map.setPaintProperty('counties-extrusion', 'fill-extrusion-color', fillExpr);
    map.setPaintProperty('counties-extrusion', 'fill-extrusion-height', heightExpr);

    map.setPaintProperty('agency-bubbles', 'circle-color', bubbleColorExpr);
    map.setPaintProperty('agency-bubbles', 'circle-stroke-color', palette.bubbleStroke);
    map.setPaintProperty('agency-bubble-selected', 'circle-stroke-color', palette.selectedStroke);

    map.setLayoutProperty(
      'basemap-light',
      'visibility',
      basemapEnabled && theme === 'light' ? 'visible' : 'none',
    );
    map.setLayoutProperty(
      'basemap-dark',
      'visibility',
      basemapEnabled && theme === 'dark' ? 'visible' : 'none',
    );
  }, [mapReady, theme, propName, stops, basemapEnabled]);

  // 6. Toggle 2D vs 3D mode smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setLayoutProperty('counties-fill', 'visibility', mode === '2d' ? 'visible' : 'none');
    map.setLayoutProperty('counties-extrusion', 'visibility', mode === '3d' ? 'visible' : 'none');
    map.easeTo({
      pitch: mode === '3d' ? 48 : 0,
      bearing: mode === '3d' ? -8 : 0,
      duration: 600,
    });
  }, [mapReady, mode]);

  // 7. Highlight selected county & selected agency
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setFilter('county-selected', ['==', ['get', 'fips'], selectedFips ?? '']);
    map.setFilter('agency-bubble-selected', ['==', ['get', 'id'], selectedAgencyId ?? -1]);
  }, [mapReady, selectedFips, selectedAgencyId]);

  // 8. Handle flyTo requests (regions, searched counties/agencies, resets)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !flyToRequest) return;
    map.fitBounds(flyToRequest.bounds, {
      padding: getMapPadding(Boolean(selectedFips || selectedAgencyId)),
      duration: 750,
      maxZoom: flyToRequest.maxZoom ?? 8.5,
    });
  }, [mapReady, flyToRequest, selectedFips, selectedAgencyId]);

  // 9. Handle zoom step signals
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !zoomSignal) return;
    if (zoomSignal.delta > 0) {
      map.zoomIn({ duration: 260 });
    } else {
      map.zoomOut({ duration: 260 });
    }
  }, [mapReady, zoomSignal]);

  // Smart tooltip screen clamping
  const tooltipStyle = useMemo(() => {
    if (!hoverState || typeof window === 'undefined') return undefined;
    const width = 286;
    const height = 168;
    const x =
      hoverState.x + width + 24 > window.innerWidth
        ? hoverState.x - width - 16
        : hoverState.x + 16;
    const y =
      hoverState.y + height + 24 > window.innerHeight
        ? hoverState.y - height - 12
        : hoverState.y + 14;
    return { left: `${Math.max(8, x)}px`, top: `${Math.max(8, y)}px` };
  }, [hoverState]);

  const activeMetricDef = METRIC_DEFINITIONS[metric];

  const renderCountyHoverValues = (props: CountyGeoProperties & Record<string, unknown>) => {
    const countyCost = isHist ? props.h_cost : props.cost;
    const countyCph = isHist ? props.h_cph : props.cph;
    const countyCpc = isHist ? props.h_cpc : props.cpc;
    const countyQty = isHist ? props.h_qty : props.qty;
    const countyItems = isHist ? props.h_items : props.items;
    const catCostKey = isHist ? `hc_${category}` : `c_${category}`;
    const catQtyKey = isHist ? `hq_${category}` : `q_${category}`;

    return (
      <>
        <div className="tooltip-title">{props.name}</div>
        <div className="tooltip-meta">
          FIPS {props.fips}
          {(isHist ? props.h_rank : props.rank)
            ? ` · Rank #${isHist ? props.h_rank : props.rank} Nationally`
            : ''}
        </div>
        <div className="tooltip-grid">
          {hasDynamicFilter ? (
            <>
              <span className="tooltip-key">Filtered Value</span>
              <span className="tooltip-val">
                {formatCompactCurrency(Number(props.c_active ?? 0))}
              </span>
              <span className="tooltip-key">Filtered Units</span>
              <span className="tooltip-val">{formatNumber(Number(props.q_active ?? 0))}</span>
            </>
          ) : category !== 'all' ? (
            <>
              <span className="tooltip-key">Category Value</span>
              <span className="tooltip-val">
                {formatCompactCurrency(Number(props[catCostKey] ?? 0))}
              </span>
              <span className="tooltip-key">Category Units</span>
              <span className="tooltip-val">{formatNumber(Number(props[catQtyKey] ?? 0))}</span>
            </>
          ) : null}

          <span className="tooltip-key">
            {isHist ? 'Historical Total' : 'Active Total'}
          </span>
          <span className="tooltip-val">
            {countyCost > 0 ? formatCurrency(countyCost) : '$0'}
          </span>
          <span className="tooltip-key">{activeMetricDef.shortLabel}</span>
          <span className="tooltip-val">
            {metric === 'totalCost'
              ? formatCompactCurrency(countyCost)
              : metric === 'costPerHousehold'
                ? formatCurrency(countyCph)
                : metric === 'costPerCapita'
                  ? formatCurrency(countyCpc)
                  : metric === 'totalQty'
                    ? formatNumber(countyQty)
                    : formatNumber(countyItems)}
          </span>
          {!isHist && (
            <>
              <span className="tooltip-key">Local Agencies</span>
              <span className="tooltip-val">{formatNumber(props.agencies)}</span>
            </>
          )}
          <span className="tooltip-key">Housing Units</span>
          <span className="tooltip-val">{formatNumber(props.hh)}</span>
        </div>
        <div className="tooltip-hint">
          {demil !== 'all' || yearMin !== null || yearMax !== null
            ? 'Click county for itemized NSN & DEMIL breakdown'
            : 'Click county to inspect full equipment ledger'}
        </div>
      </>
    );
  };

  return (
    <div className="map-canvas-container">
      {!useSvgFallback && <div ref={containerRef} style={{ width: '100%', height: '100%' }} />}

      {useSvgFallback && filteredCounties && (
        <SvgFallbackMap
          counties={filteredCounties}
          propName={propName}
          stops={stops}
          theme={theme}
          selectedFips={selectedFips}
          onSelectCounty={onSelectCounty}
          onHover={setHoverState}
        />
      )}

      {!atlas && !loadError && (
        <div className="map-status-banner">Loading 3,221 U.S. county boundaries…</div>
      )}

      {loadError && (
        <div className="map-status-banner" role="alert">
          Unable to load map geometry: {loadError}
        </div>
      )}

      {hoverState && tooltipStyle && (
        <div className="map-tooltip" style={tooltipStyle} role="status">
          {hoverState.kind === 'agency' ? (
            <>
              <div className="tooltip-title">{hoverState.point.name}</div>
              <div className="tooltip-meta">
                {AGENCY_TYPE_MAP[hoverState.point.type]?.label ?? hoverState.point.type} ·{' '}
                {hoverState.point.state}
              </div>
              <div className="tooltip-grid">
                <span className="tooltip-key">Active Inventory</span>
                <span className="tooltip-val">{formatCurrency(hoverState.point.cost)}</span>
                <span className="tooltip-key">DEMIL D/C Controlled</span>
                <span className="tooltip-val">
                  {formatCurrency(hoverState.point.combatCost)}
                </span>
                <span className="tooltip-key">Units / Line Items</span>
                <span className="tooltip-val">
                  {formatNumber(hoverState.point.qty)} / {formatNumber(hoverState.point.items)}
                </span>
              </div>
              <div className="tooltip-hint">Click agency bubble to inspect dossier</div>
            </>
          ) : (
            renderCountyHoverValues(hoverState.props)
          )}
        </div>
      )}
    </div>
  );
}
