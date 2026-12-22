import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TITLE, getDocumentTitle, type LoadedDossier } from '../src/lib/title.js';
import { parseUrlState } from '../src/lib/urlState.js';

const county: LoadedDossier = { kind: 'county', id: '04013', name: 'Maricopa County, AZ' };
const agency: LoadedDossier = { kind: 'agency', id: 7, name: 'MESA PD (AZ)' };
const title = (search: string, loaded: LoadedDossier | null = null) =>
  getDocumentTitle(parseUrlState(search), loaded);

describe('getDocumentTitle', () => {
  it('keeps the default in step with index.html', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(`<title>${DEFAULT_TITLE}</title>`);
  });

  it('names each view and the open dossier', () => {
    expect(title('')).toBe(DEFAULT_TITLE);
    expect(title('?view=activity')).toBe('Q4 FY26 Activity — 1033 Program Map');
    expect(title('?view=analytics')).toBe('Rankings & Data — 1033 Program Map');
    expect(title('?view=compare')).toBe('Compare Counties — 1033 Program Map');
    expect(title('?county=04013', county)).toBe('Maricopa County, AZ — 1033 Program Map');
    expect(title('?agency=7', agency)).toBe('MESA PD (AZ) — 1033 Program Map');
  });

  it('falls back to the default when the loaded dossier is closed, stale, or not rendered', () => {
    expect(title('', county)).toBe(DEFAULT_TITLE);
    expect(title('?county=06037', county)).toBe(DEFAULT_TITLE);
    expect(title('?agency=7&lens=historical_2014', agency)).toBe(DEFAULT_TITLE);
    expect(title('?view=compare&county=04013', county)).toBe('Compare Counties — 1033 Program Map');
  });
});
