import {
  Activity,
  BarChart3,
  GitCompareArrows,
  Info,
  Map as MapIcon,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import type { DatasetLens } from '../../shared/types.js';
import type { ThemeMode } from '../lib/colorScales.js';
import type { AppView } from '../lib/urlState.js';

interface HeaderProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  lens: DatasetLens;
  onChangeLens: (lens: DatasetLens) => void;
  compareCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onOpenAbout: () => void;
}

export function Header({
  view,
  onChangeView,
  lens,
  onChangeLens,
  compareCount,
  theme,
  onToggleTheme,
  onOpenSearch,
  onOpenAbout,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="brand-group">
        <div className="brand-mark" aria-hidden="true">
          <MapIcon size={18} strokeWidth={2.1} />
        </div>
        <div className="brand-titles">
          <h1 className="brand-title">1033 Program Map</h1>
          <p className="brand-subtitle">
            U.S. Military Equipment Transfers to Law Enforcement
          </p>
        </div>
      </div>

      <nav className="header-nav" aria-label="Primary views">
        <button
          id="nav-tab-map"
          type="button"
          className={`nav-tab ${view === 'map' ? 'active' : ''}`}
          onClick={() => onChangeView('map')}
        >
          <MapIcon size={15} />
          <span className="label-full">Explore Map</span>
          <span className="label-short">Map</span>
        </button>
        <button
          id="nav-tab-activity"
          type="button"
          className={`nav-tab ${view === 'activity' ? 'active' : ''}`}
          onClick={() => onChangeView('activity')}
        >
          <Activity size={15} />
          <span className="label-full">Q4 FY26 Activity</span>
          <span className="label-short">Activity</span>
        </button>
        <button
          id="nav-tab-analytics"
          type="button"
          className={`nav-tab ${view === 'analytics' ? 'active' : ''}`}
          onClick={() => onChangeView('analytics')}
        >
          <BarChart3 size={15} />
          <span className="label-full">Rankings &amp; Data</span>
          <span className="label-short">Rankings</span>
        </button>
        <button
          id="nav-tab-compare"
          type="button"
          className={`nav-tab ${view === 'compare' ? 'active' : ''}`}
          onClick={() => onChangeView('compare')}
        >
          <GitCompareArrows size={15} />
          <span>Compare</span>
          {compareCount > 0 && <span className="nav-badge">{compareCount}</span>}
        </button>
      </nav>

      <div className="lens-switcher" role="group" aria-label="Dataset lens switcher">
        <button
          id="lens-btn-active"
          type="button"
          className={`lens-btn ${lens === 'active_2026' ? 'active' : ''}`}
          onClick={() => onChangeLens('active_2026')}
          title="DLA LESO Active Controlled Inventory as of September 30, 2026"
        >
          Active 2026
        </button>
        <button
          id="lens-btn-historical"
          type="button"
          className={`lens-btn ${lens === 'historical_2014' ? 'active' : ''}`}
          onClick={() => onChangeLens('historical_2014')}
          title="2006–2014 New York Times Upshot Historical Transfer Archive"
        >
          2006–2014
        </button>
      </div>

      <div className="header-actions">
        <button
          id="btn-open-search"
          type="button"
          className="search-trigger"
          onClick={onOpenSearch}
          aria-label="Search atlas"
        >
          <span className="search-trigger-left">
            <Search size={14} />
            <span className="search-trigger-text">Search atlas…</span>
          </span>
          <kbd className="kbd-shortcut">⌘K</kbd>
        </button>

        <button
          id="btn-toggle-theme"
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>

        <button
          id="btn-open-about"
          type="button"
          className="icon-btn"
          onClick={onOpenAbout}
          aria-label="About the 1033 Program dataset"
          title="About & Methodology"
        >
          <Info size={16} />
        </button>
      </div>
    </header>
  );
}
