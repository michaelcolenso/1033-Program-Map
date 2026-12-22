import type { UrlAppState } from './urlState.js';

/** Must match the <title> in index.html. */
export const DEFAULT_TITLE = '1033 Program Map — DoD Equipment Transfers to Law Enforcement (2026)';
const SITE_NAME = '1033 Program Map';

const VIEW_TITLES = {
  activity: 'Q4 FY26 Activity',
  analytics: 'Rankings & Data',
  compare: 'Compare Counties',
} as const;

export type LoadedDossier =
  | { kind: 'county'; id: string; name: string }
  | { kind: 'agency'; id: number; name: string };

/** Dossiers only render on the map view, and agency dossiers only in the 2026 lens. */
export function getDocumentTitle(
  state: Pick<UrlAppState, 'view' | 'lens' | 'county' | 'agency'>,
  loaded: LoadedDossier | null,
): string {
  if (state.view !== 'map') return `${VIEW_TITLES[state.view]} — ${SITE_NAME}`;

  const isOpen =
    loaded?.kind === 'county'
      ? loaded.id === state.county
      : loaded?.kind === 'agency' &&
        !state.county &&
        state.lens === 'active_2026' &&
        loaded.id === state.agency;
  return loaded && isOpen ? `${loaded.name} — ${SITE_NAME}` : DEFAULT_TITLE;
}
