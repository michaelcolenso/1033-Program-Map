import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry, LineString, MultiLineString } from 'geojson';
import type { CountyGeoProperties } from '../../shared/types.js';
import { CATEGORIES } from '../../shared/categories.js';

export interface ParsedUsAtlas {
  counties: FeatureCollection<Geometry, CountyGeoProperties & Record<string, unknown>>;
  statesMesh: MultiLineString;
  nationMesh: MultiLineString;
  graticule: FeatureCollection<LineString>;
}

export type RegionPreset = 'CONUS' | 'AK' | 'HI' | 'PR';

export const REGION_BOUNDS: Record<RegionPreset, [[number, number], [number, number]]> = {
  CONUS: [
    [-125.2, 24.0],
    [-66.4, 49.6],
  ],
  AK: [
    [-179.2, 51.2],
    [-129.9, 71.5],
  ],
  HI: [
    [-160.5, 18.8],
    [-154.6, 22.4],
  ],
  PR: [
    [-68.0, 17.8],
    [-65.1, 18.6],
  ],
};

export function createCartographicGraticule(): FeatureCollection<LineString> {
  const features: FeatureCollection<LineString>['features'] = [];

  // Parallels every 5 degrees from 15N to 75N
  for (let lat = 15; lat <= 75; lat += 5) {
    const coords: Array<[number, number]> = [];
    for (let lng = -180; lng <= -60; lng += 2) {
      coords.push([lng, lat]);
    }
    features.push({
      type: 'Feature',
      properties: { kind: 'parallel', value: lat },
      geometry: { type: 'LineString', coordinates: coords },
    });
  }

  // Meridians every 5 degrees from -180 to -60
  for (let lng = -180; lng <= -60; lng += 5) {
    const coords: Array<[number, number]> = [];
    for (let lat = 15; lat <= 75; lat += 2) {
      coords.push([lng, lat]);
    }
    features.push({
      type: 'Feature',
      properties: { kind: 'meridian', value: lng },
      geometry: { type: 'LineString', coordinates: coords },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function parseUsAtlasTopoJson(raw: unknown): ParsedUsAtlas {
  const topo = raw as Topology<{
    counties: GeometryCollection<CountyGeoProperties>;
    states: GeometryCollection;
    nation: GeometryCollection;
  }>;

  const counties = feature(
    topo,
    topo.objects.counties,
  ) as unknown as FeatureCollection<Geometry, CountyGeoProperties & Record<string, unknown>>;

  // Precompute per-category per-household and per-capita normalized fields on each feature
  // so MapLibre GPU filter expressions update instantaneously on category switch.
  for (const feat of counties.features) {
    const p = feat.properties;
    const hh = p.hh && p.hh > 0 ? p.hh : null;
    const pop = p.pop && p.pop > 0 ? p.pop : null;

    for (const cat of CATEGORIES) {
      const catCost = Number(p[`c_${cat.slug}`] ?? 0);
      if (catCost > 0) {
        p[`cph_${cat.slug}`] = hh ? Number((catCost / hh).toFixed(2)) : 0;
        p[`cpc_${cat.slug}`] = pop ? Number((catCost / pop).toFixed(2)) : 0;
      } else {
        p[`cph_${cat.slug}`] = 0;
        p[`cpc_${cat.slug}`] = 0;
      }

      const histCatCost = Number(p[`hc_${cat.slug}`] ?? 0);
      if (histCatCost > 0) {
        p[`hcph_${cat.slug}`] = hh ? Number((histCatCost / hh).toFixed(2)) : 0;
        p[`hcpc_${cat.slug}`] = pop ? Number((histCatCost / pop).toFixed(2)) : 0;
      } else {
        p[`hcph_${cat.slug}`] = 0;
        p[`hcpc_${cat.slug}`] = 0;
      }
    }
  }

  const statesMesh = mesh(topo, topo.objects.states) as MultiLineString;
  const nationMesh = mesh(topo, topo.objects.nation) as MultiLineString;

  return {
    counties,
    statesMesh,
    nationMesh,
    graticule: createCartographicGraticule(),
  };
}
