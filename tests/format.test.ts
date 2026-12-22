import { describe, expect, it } from 'vitest';
import {
  formatCompactCurrency,
  formatCurrency,
  formatOrdinal,
} from '../src/lib/format.js';
import {
  CHOROPLETH_RAMPS,
  getActivePropertyName,
  getColorForValue,
  getLegendBuckets,
  ZERO_FILL_COLOR,
} from '../src/lib/colorScales.js';
import { parseUrlState, serializeUrlState } from '../src/lib/urlState.js';

describe('Client Formatting, Color Scales & URL State', () => {
  it('formats currency, compact currency, and ordinals accurately', () => {
    expect(formatCurrency(123456)).toBe('$123,456');
    expect(formatCurrency(42.5)).toBe('$42.50');
    expect(formatCurrency(null)).toBe('—');
    expect(formatCompactCurrency(1_407_347_019.78)).toBe('$1.41B');
    expect(formatCompactCurrency(1_583_728_322.14)).toBe('$1.58B');
    expect(formatCompactCurrency(210_474_830.83)).toBe('$210.5M');
    expect(formatCompactCurrency(14_500)).toBe('$14.5K');
    expect(formatOrdinal(1)).toBe('1st');
    expect(formatOrdinal(2)).toBe('2nd');
    expect(formatOrdinal(3)).toBe('3rd');
    expect(formatOrdinal(11)).toBe('11th');
    expect(formatOrdinal(23)).toBe('23rd');
  });

  it('maps values cleanly across light and dark choropleth stops and dual-lens property keys', () => {
    const stops: [number, number, number, number, number] = [1, 10, 50, 150, 500];
    expect(getColorForValue(0, stops, 'light')).toBe(ZERO_FILL_COLOR.light);
    expect(getColorForValue(null, stops, 'dark')).toBe(ZERO_FILL_COLOR.dark);
    expect(getColorForValue(5, stops, 'light')).toBe(CHOROPLETH_RAMPS.light[0]);
    expect(getColorForValue(25, stops, 'light')).toBe(CHOROPLETH_RAMPS.light[1]);
    expect(getColorForValue(100, stops, 'light')).toBe(CHOROPLETH_RAMPS.light[2]);
    expect(getColorForValue(300, stops, 'light')).toBe(CHOROPLETH_RAMPS.light[3]);
    expect(getColorForValue(800, stops, 'light')).toBe(CHOROPLETH_RAMPS.light[4]);

    const buckets = getLegendBuckets('costPerHousehold', 'all', false, 'light');
    expect(buckets).toHaveLength(5);

    expect(getActivePropertyName('costPerHousehold', 'all', false, 'active_2026')).toBe('cph');
    expect(getActivePropertyName('costPerHousehold', 'all', false, 'historical_2014')).toBe('h_cph');
    expect(getActivePropertyName('totalCost', 'aircraft', false, 'historical_2014')).toBe('hc_aircraft');
    expect(getActivePropertyName('costPerHousehold', 'aircraft', false, 'historical_2014')).toBe('hcph_aircraft');
    expect(getActivePropertyName('totalCost', 'all', true, 'active_2026')).toBe('c_active');
    expect(getActivePropertyName('costPerHousehold', 'all', true, 'active_2026')).toBe('cph_active');
  });

  it('round-trips v3 URL search state safely including lens, agency, DEMIL, year range, and bubbles', () => {
    const initial = parseUrlState(
      '?view=activity&county=12009&metric=totalCost&category=aircraft&demil=combat&yearMin=2025&yearMax=2018&bubbles=1&q=HELICOPTER&mode=3d&compare=12009,01073,06067&state=FL',
    );
    expect(initial).toEqual({
      lens: 'active_2026',
      view: 'activity',
      county: '12009',
      agency: null,
      metric: 'totalCost',
      category: 'aircraft',
      demil: 'combat',
      yearMin: 2018,
      yearMax: 2025,
      bubbles: true,
      q: 'HELICOPTER',
      mode: '3d',
      compare: ['12009', '01073', '06067'],
      state: 'FL',
    });

    const serialized = serializeUrlState(initial);
    expect(parseUrlState(serialized)).toEqual(initial);
    expect(serializeUrlState(parseUrlState(''))).toBe('');

    const withAgency = parseUrlState('?agency=42&demil=D&bubbles=true');
    expect(withAgency.agency).toBe(42);
    expect(withAgency.demil).toBe('D');
    expect(withAgency.bubbles).toBe(true);

    const hist = parseUrlState('?lens=historical_2014&demil=D&yearMin=2020&bubbles=1');
    expect(hist.lens).toBe('historical_2014');
    expect(hist.demil).toBe('all');
    expect(hist.yearMin).toBeNull();
    expect(hist.bubbles).toBe(false);
  });
});
