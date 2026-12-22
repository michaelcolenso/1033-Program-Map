import { useCallback, useEffect, useState } from 'react';
import { STATE_BY_FIPS, US_STATES } from '../shared/states.js';
import type {
  AgencyDossier,
  AgencyMapPoint,
  CountyDossier,
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  EquipmentMapResponse,
  MetricKey,
  NationalSummary,
} from '../shared/types.js';
import {
  fetchAgencyDossier,
  fetchAgencyPoints,
  fetchCountyDossier,
  fetchEquipmentMap,
  fetchSummary,
} from './lib/api.js';
import type { ThemeMode } from './lib/colorScales.js';
import { REGION_BOUNDS, type RegionPreset } from './lib/geo.js';
import { getDocumentTitle, type LoadedDossier } from './lib/title.js';
import {
  parseUrlState,
  serializeUrlState,
  type AppView,
  type UrlAppState,
} from './lib/urlState.js';
import { AboutModal } from './components/AboutModal.js';
import { ActivityView } from './components/ActivityView.js';
import { AgencyDrawer } from './components/AgencyDrawer.js';
import { AnalyticsView } from './components/AnalyticsView.js';
import { CommandSearch } from './components/CommandSearch.js';
import { CompareView } from './components/CompareView.js';
import { CountyDrawer } from './components/CountyDrawer.js';
import { Header } from './components/Header.js';
import { KpiStrip } from './components/KpiStrip.js';
import { MapCanvas, type MapFlyToRequest } from './components/MapCanvas.js';
import { MapControls } from './components/MapControls.js';
import { MapLegend } from './components/MapLegend.js';
import { TimelineBar } from './components/TimelineBar.js';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem('1033-theme');
  return saved === 'dark' ? 'dark' : 'light';
}

export function App() {
  const [urlState, setUrlState] = useState<UrlAppState>(() =>
    parseUrlState(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [basemapEnabled, setBasemapEnabled] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [webglActive, setWebglActive] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [activitySearch, setActivitySearch] = useState('');

  const [summary, setSummary] = useState<NationalSummary | null>(null);
  const [gearMap, setGearMap] = useState<EquipmentMapResponse | null>(null);
  const [agencyPoints, setAgencyPoints] = useState<AgencyMapPoint[]>([]);
  const [loadedDossier, setLoadedDossier] = useState<LoadedDossier | null>(null);
  const [flyToRequest, setFlyToRequest] = useState<MapFlyToRequest | null>(null);
  const [zoomSignal, setZoomSignal] = useState<{ delta: number; nonce: number } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('1033-theme', theme);
  }, [theme]);

  useEffect(() => {
    const nextSearch = serializeUrlState(urlState);
    const nextUrl = `${window.location.pathname}${nextSearch}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== nextUrl) {
      const prev = parseUrlState(window.location.search);
      const isNavChange =
        prev.view !== urlState.view ||
        prev.county !== urlState.county ||
        prev.agency !== urlState.agency;
      if (isNavChange) {
        window.history.pushState(null, '', nextUrl);
      } else {
        window.history.replaceState(null, '', nextUrl);
      }
    }
  }, [urlState]);

  useEffect(() => {
    document.title = getDocumentTitle(urlState, loadedDossier);
  }, [urlState, loadedDossier]);

  const handleCountyLoaded = useCallback(({ county }: CountyDossier) => {
    setLoadedDossier({ kind: 'county', id: county.fips, name: county.name });
  }, []);

  const handleAgencyLoaded = useCallback(({ agency }: AgencyDossier) => {
    setLoadedDossier({
      kind: 'agency',
      id: agency.id,
      name: `${agency.agencyName} (${agency.stateCode})`,
    });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setUrlState(parseUrlState(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // The phone filter sheet is a native modal dialog and handles its own keys.
      if (document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (!inInput && e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (aboutOpen) setAboutOpen(false);
        else if (urlState.agency) {
          setUrlState((prev) => ({ ...prev, agency: null }));
        } else if (urlState.county) {
          setUrlState((prev) => ({ ...prev, county: null }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, aboutOpen, urlState.county, urlState.agency]);

  // Fetch national summary whenever lens changes
  useEffect(() => {
    const controller = new AbortController();
    fetchSummary(urlState.lens, controller.signal)
      .then(setSummary)
      .catch(() => {});
    return () => controller.abort();
  }, [urlState.lens]);

  // Fetch dynamic map overlay whenever query, category, DEMIL tier, or ship-year filter changes
  useEffect(() => {
    const isActive2026 = urlState.lens === 'active_2026';
    const hasFilter =
      Boolean(urlState.q) ||
      urlState.category !== 'all' ||
      (isActive2026 &&
        (urlState.demil !== 'all' ||
          urlState.yearMin !== null ||
          urlState.yearMax !== null));

    if (!hasFilter) {
      setGearMap(null);
      return;
    }

    const controller = new AbortController();
    fetchEquipmentMap(
      {
        lens: urlState.lens,
        q: urlState.q || undefined,
        category: urlState.category,
        demil: isActive2026 ? urlState.demil : 'all',
        yearMin: isActive2026 ? urlState.yearMin : null,
        yearMax: isActive2026 ? urlState.yearMax : null,
      },
      controller.signal,
    )
      .then(setGearMap)
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setGearMap(null);
        }
      });
    return () => controller.abort();
  }, [
    urlState.lens,
    urlState.q,
    urlState.category,
    urlState.demil,
    urlState.yearMin,
    urlState.yearMax,
  ]);

  // Fetch geocoded agency bubble coordinates when Bubbles overlay is active
  useEffect(() => {
    if (urlState.view !== 'map' || urlState.lens !== 'active_2026' || !urlState.bubbles) {
      return;
    }
    const controller = new AbortController();
    fetchAgencyPoints(
      {
        category: urlState.category,
        demil: urlState.demil,
        yearMin: urlState.yearMin,
        yearMax: urlState.yearMax,
        q: urlState.q || undefined,
      },
      controller.signal,
    )
      .then((res) => setAgencyPoints(res.points))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setAgencyPoints([]);
        }
      });
    return () => controller.abort();
  }, [
    urlState.view,
    urlState.lens,
    urlState.bubbles,
    urlState.category,
    urlState.demil,
    urlState.yearMin,
    urlState.yearMax,
    urlState.q,
  ]);

  const flyToCounty = useCallback(
    (fips: string) => {
      fetchCountyDossier(fips, urlState.lens)
        .then((dossier) => {
          if (dossier.county.bbox) {
            const [w, s, e, n] = dossier.county.bbox;
            setFlyToRequest({
              bounds: [
                [w, s],
                [e, n],
              ],
              maxZoom: 8.5,
              nonce: Date.now(),
            });
          }
        })
        .catch(() => {});
    },
    [urlState.lens],
  );

  const flyToAgency = useCallback((agencyId: number) => {
    fetchAgencyDossier(agencyId)
      .then((dossier) => {
        const ag = dossier.agency;
        if (ag.lng !== null && ag.lat !== null) {
          setFlyToRequest({
            bounds: [
              [ag.lng - 0.32, ag.lat - 0.22],
              [ag.lng + 0.32, ag.lat + 0.22],
            ],
            maxZoom: 9.5,
            nonce: Date.now(),
          });
          return;
        }
        const st = US_STATES.find((s) => s.code === ag.stateCode);
        if (st) {
          const [w, s, e, n] = st.bbox;
          setFlyToRequest({
            bounds: [
              [w, s],
              [e, n],
            ],
            maxZoom: 7.2,
            nonce: Date.now(),
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleChangeLens = useCallback((lens: DatasetLens) => {
    if (lens === 'historical_2014') {
      setTimelineOpen(false);
      setUrlState((prev) => ({
        ...prev,
        lens,
        view: prev.view === 'activity' ? 'map' : prev.view,
        agency: null,
        demil: 'all',
        yearMin: null,
        yearMax: null,
        bubbles: false,
      }));
    } else {
      setUrlState((prev) => ({ ...prev, lens }));
    }
  }, []);

  const handleSelectCountyFromMap = useCallback((fips: string) => {
    setUrlState((prev) => ({ ...prev, county: fips, agency: null }));
  }, []);

  const handleSelectAgencyFromMap = useCallback((agencyId: number) => {
    setUrlState((prev) => ({ ...prev, agency: agencyId, county: null }));
  }, []);

  const handleInspectCountyOnMap = useCallback(
    (fips: string) => {
      setUrlState((prev) => ({ ...prev, view: 'map', county: fips, agency: null }));
      flyToCounty(fips);
    },
    [flyToCounty],
  );

  const handleInspectAgencyOnMap = useCallback(
    (agencyId: number) => {
      setUrlState((prev) => ({
        ...prev,
        lens: 'active_2026',
        view: 'map',
        agency: agencyId,
        county: null,
      }));
      flyToAgency(agencyId);
    },
    [flyToAgency],
  );

  const handleFlyToStateOnMap = useCallback((stateFips: string) => {
    const st = STATE_BY_FIPS[stateFips];
    if (!st) return;
    const [w, s, e, n] = st.bbox;
    setUrlState((prev) => ({ ...prev, view: 'map', state: st.code }));
    setFlyToRequest({
      bounds: [
        [w, s],
        [e, n],
      ],
      maxZoom: 7.5,
      nonce: Date.now(),
    });
  }, []);

  const handleToggleCompare = useCallback((fips: string) => {
    setUrlState((prev) => {
      if (prev.compare.includes(fips)) {
        return { ...prev, compare: prev.compare.filter((id) => id !== fips) };
      }
      if (prev.compare.length >= 3) {
        return prev;
      }
      return { ...prev, compare: [...prev.compare, fips] };
    });
  }, []);

  const handleSelectRegion = useCallback((region: RegionPreset) => {
    setFlyToRequest({
      bounds: REGION_BOUNDS[region],
      maxZoom: 7,
      nonce: Date.now(),
    });
  }, []);

  const hasDrawer = Boolean(urlState.county || (urlState.lens === 'active_2026' && urlState.agency));
  const showTimeline = timelineOpen && urlState.lens === 'active_2026';

  return (
    <div className="app-shell">
      <Header
        view={urlState.view}
        onChangeView={(view: AppView) => setUrlState((prev) => ({ ...prev, view }))}
        lens={urlState.lens}
        onChangeLens={handleChangeLens}
        compareCount={urlState.compare.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      {urlState.view === 'map' && (
        <main
          className={`map-workspace ${hasDrawer ? 'has-drawer' : ''} ${
            showTimeline ? 'has-timeline' : ''
          }`}
        >
          <MapCanvas
            lens={urlState.lens}
            metric={urlState.metric}
            category={urlState.category}
            demil={urlState.demil}
            yearMin={urlState.yearMin}
            yearMax={urlState.yearMax}
            gearMap={gearMap}
            bubbles={urlState.bubbles}
            agencyPoints={agencyPoints}
            selectedFips={urlState.county}
            selectedAgencyId={urlState.agency}
            onSelectCounty={handleSelectCountyFromMap}
            onSelectAgency={handleSelectAgencyFromMap}
            theme={theme}
            mode={urlState.mode}
            basemapEnabled={basemapEnabled}
            flyToRequest={flyToRequest}
            zoomSignal={zoomSignal}
            onWebglStateChange={setWebglActive}
          />

          <div className="map-top-overlay">
            <KpiStrip
              lens={urlState.lens}
              summary={summary}
              category={urlState.category}
              demil={urlState.demil}
              yearMin={urlState.yearMin}
              yearMax={urlState.yearMax}
              gearMap={gearMap}
              onSelectGearTerm={(term) =>
                setUrlState((prev) => ({ ...prev, q: term, category: 'all' }))
              }
            />
            <MapControls
              lens={urlState.lens}
              metric={urlState.metric}
              onChangeMetric={(metric: MetricKey) =>
                setUrlState((prev) => ({ ...prev, metric }))
              }
              category={urlState.category}
              onChangeCategory={(category: EquipmentCategory | 'all') =>
                setUrlState((prev) => ({ ...prev, category }))
              }
              demil={urlState.demil}
              onChangeDemil={(demil: DemilFilter) =>
                setUrlState((prev) => ({ ...prev, demil }))
              }
              bubbles={urlState.bubbles}
              onToggleBubbles={() =>
                setUrlState((prev) => ({ ...prev, bubbles: !prev.bubbles }))
              }
              timelineOpen={timelineOpen}
              onToggleTimeline={() => setTimelineOpen((v) => !v)}
              yearMin={urlState.yearMin}
              yearMax={urlState.yearMax}
              onClearYearRange={() =>
                setUrlState((prev) => ({ ...prev, yearMin: null, yearMax: null }))
              }
              gearQuery={urlState.q}
              onClearGearQuery={() => setUrlState((prev) => ({ ...prev, q: '' }))}
              mode={urlState.mode}
              onToggleMode={() =>
                setUrlState((prev) => ({
                  ...prev,
                  mode: prev.mode === '2d' ? '3d' : '2d',
                }))
              }
              basemapEnabled={basemapEnabled}
              onToggleBasemap={() => setBasemapEnabled((b) => !b)}
              theme={theme}
              onSelectRegion={handleSelectRegion}
              onZoomIn={() =>
                setZoomSignal((prev) => ({ delta: 1, nonce: (prev?.nonce ?? 0) + 1 }))
              }
              onZoomOut={() =>
                setZoomSignal((prev) => ({ delta: -1, nonce: (prev?.nonce ?? 0) + 1 }))
              }
              onResetView={() => {
                setUrlState((prev) => ({
                  ...prev,
                  county: null,
                  agency: null,
                  q: '',
                  category: 'all',
                  demil: 'all',
                  yearMin: null,
                  yearMax: null,
                  state: null,
                }));
                handleSelectRegion('CONUS');
              }}
              webglActive={webglActive}
            />
          </div>

          <TimelineBar
            open={showTimeline}
            timeline={summary?.timeline ?? []}
            yearMin={urlState.yearMin}
            yearMax={urlState.yearMax}
            onChangeRange={(yearMin, yearMax) =>
              setUrlState((prev) => ({ ...prev, yearMin, yearMax }))
            }
            onClose={() => setTimelineOpen(false)}
            theme={theme}
          />

          <MapLegend
            lens={urlState.lens}
            metric={urlState.metric}
            category={urlState.category}
            demil={urlState.demil}
            yearMin={urlState.yearMin}
            yearMax={urlState.yearMax}
            gearQuery={urlState.q}
            bubbles={urlState.bubbles}
            agencyPointCount={agencyPoints.length}
            theme={theme}
          />

          <CountyDrawer
            fips={urlState.county}
            lens={urlState.lens}
            onClose={() => setUrlState((prev) => ({ ...prev, county: null }))}
            onLoaded={handleCountyLoaded}
            onSelectAgency={handleInspectAgencyOnMap}
            compareList={urlState.compare}
            onToggleCompare={handleToggleCompare}
            initialCategoryFilter={urlState.category}
            theme={theme}
          />

          {urlState.lens === 'active_2026' && (
            <AgencyDrawer
              agencyId={urlState.agency}
              onClose={() => setUrlState((prev) => ({ ...prev, agency: null }))}
              onLoaded={handleAgencyLoaded}
              onInspectCounty={handleInspectCountyOnMap}
              theme={theme}
            />
          )}
        </main>
      )}

      {urlState.view === 'activity' && (
        <ActivityView
          summary={summary}
          initialSearch={activitySearch}
          onSelectAgency={handleInspectAgencyOnMap}
          onInspectCounty={handleInspectCountyOnMap}
          theme={theme}
        />
      )}

      {urlState.view === 'analytics' && (
        <AnalyticsView
          lens={urlState.lens}
          summary={summary}
          theme={theme}
          compareList={urlState.compare}
          onToggleCompare={handleToggleCompare}
          onInspectCountyOnMap={handleInspectCountyOnMap}
          onSelectAgency={handleInspectAgencyOnMap}
          onFlyToStateOnMap={handleFlyToStateOnMap}
          onFilterCategoryOnMap={(cat) =>
            setUrlState((prev) => ({ ...prev, view: 'map', category: cat, q: '' }))
          }
          onFilterGearOnMap={(q) =>
            setUrlState((prev) => ({ ...prev, view: 'map', q, category: 'all' }))
          }
        />
      )}

      {urlState.view === 'compare' && (
        <CompareView
          lens={urlState.lens}
          compareList={urlState.compare}
          onAddCompare={(fips) => handleToggleCompare(fips)}
          onRemoveCompare={(fips) =>
            setUrlState((prev) => ({
              ...prev,
              compare: prev.compare.filter((id) => id !== fips),
            }))
          }
          onSetCompareList={(fipsList) =>
            setUrlState((prev) => ({ ...prev, compare: fipsList.slice(0, 3) }))
          }
          onInspectCountyOnMap={handleInspectCountyOnMap}
          theme={theme}
        />
      )}

      <CommandSearch
        open={searchOpen}
        lens={urlState.lens}
        onClose={() => setSearchOpen(false)}
        onSelectAgency={handleInspectAgencyOnMap}
        onSelectCounty={handleInspectCountyOnMap}
        onSelectState={handleFlyToStateOnMap}
        onSelectGearQuery={(q) =>
          setUrlState((prev) => ({ ...prev, view: 'map', q, category: 'all' }))
        }
        onSearchActivity={(q) => {
          setActivitySearch(q);
          setUrlState((prev) => ({ ...prev, view: 'activity' }));
        }}
        theme={theme}
      />

      <AboutModal open={aboutOpen} summary={summary} onClose={() => setAboutOpen(false)} />
    </div>
  );
}

export default App;
