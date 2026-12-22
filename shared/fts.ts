export function unwrapNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val === 'string') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (val && typeof val === 'object' && '$numberLong' in val) {
    const parsed = Number((val as { $numberLong: unknown }).$numberLong);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function unwrapString(val: unknown): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number') {
    return String(val);
  }
  if (val && typeof val === 'object' && '$numberLong' in val) {
    return String((val as { $numberLong: unknown }).$numberLong ?? '').trim();
  }
  return '';
}

export function padFips(id: string | number): string {
  return String(id).trim().padStart(5, '0');
}

export function formatCountyDisplayName(
  popName: string | undefined | null,
  fallbackShortName: string | undefined | null,
  stateCode: string,
  fips: string,
): { name: string; shortName: string } {
  if (popName && popName.trim()) {
    const raw = popName.trim();
    const commaIdx = raw.lastIndexOf(',');
    const rawBase = commaIdx >= 0 ? raw.slice(0, commaIdx).trim() : raw;
    // Normalize lowercase "city" in Virginia independent cities (e.g. "Bedford city" -> "Bedford City")
    const normalizedBase = rawBase.replace(/\scity$/i, ' City');
    const shortName = normalizedBase
      .replace(/\s+(County|Parish|Borough|Census Area|Municipality)$/i, '')
      .trim();
    return {
      name: `${normalizedBase}, ${stateCode}`,
      shortName: shortName || normalizedBase,
    };
  }

  if (fallbackShortName && fallbackShortName.trim()) {
    const base = fallbackShortName.trim();
    return {
      name: `${base}, ${stateCode}`,
      shortName: base,
    };
  }

  const label = `Municipality ${fips}`;
  return {
    name: `${label}, ${stateCode}`,
    shortName: label,
  };
}

/**
 * Converts arbitrary user search text into a safe SQLite FTS5 MATCH expression.
 * Strips FTS5 syntax operators and wraps each alphanumeric token as `"token"*`.
 */
export function sanitizeFtsQuery(input: string): string | null {
  const tokens = input
    .trim()
    .replace(/["*^():\-.,/+\\[\]{}]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter((t) => t.length > 0)
    .slice(0, 8);

  if (tokens.length === 0) {
    return null;
  }

  return tokens.map((token) => `"${token}"*`).join(' ');
}
