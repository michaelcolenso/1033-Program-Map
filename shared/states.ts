export interface StateReference {
  fips: string;
  code: string;
  name: string;
  labelCoord: [number, number];
  bbox: [number, number, number, number];
  hasCountyPolygons?: boolean;
}

export const US_STATES: readonly StateReference[] = [
  { fips: '01', code: 'AL', name: 'Alabama', labelCoord: [-86.83, 32.78], bbox: [-88.47, 30.22, -84.89, 35.01], hasCountyPolygons: true },
  { fips: '02', code: 'AK', name: 'Alaska', labelCoord: [-152.27, 64.20], bbox: [-179.15, 51.21, -129.97, 71.39], hasCountyPolygons: true },
  { fips: '04', code: 'AZ', name: 'Arizona', labelCoord: [-111.66, 34.27], bbox: [-114.81, 31.33, -109.05, 37.00], hasCountyPolygons: true },
  { fips: '05', code: 'AR', name: 'Arkansas', labelCoord: [-92.44, 34.89], bbox: [-94.62, 33.00, -89.64, 36.50], hasCountyPolygons: true },
  { fips: '06', code: 'CA', name: 'California', labelCoord: [-119.61, 37.15], bbox: [-124.41, 32.53, -114.13, 42.01], hasCountyPolygons: true },
  { fips: '08', code: 'CO', name: 'Colorado', labelCoord: [-105.55, 38.99], bbox: [-109.06, 36.99, -102.04, 41.00], hasCountyPolygons: true },
  { fips: '09', code: 'CT', name: 'Connecticut', labelCoord: [-72.73, 41.62], bbox: [-73.73, 40.99, -71.79, 42.05], hasCountyPolygons: true },
  { fips: '10', code: 'DE', name: 'Delaware', labelCoord: [-75.51, 38.99], bbox: [-75.79, 38.45, -75.05, 39.84], hasCountyPolygons: true },
  { fips: '11', code: 'DC', name: 'District of Columbia', labelCoord: [-77.01, 38.90], bbox: [-77.12, 38.79, -76.91, 38.99], hasCountyPolygons: true },
  { fips: '12', code: 'FL', name: 'Florida', labelCoord: [-81.65, 28.63], bbox: [-87.63, 24.52, -80.03, 31.00], hasCountyPolygons: true },
  { fips: '13', code: 'GA', name: 'Georgia', labelCoord: [-83.44, 32.65], bbox: [-85.61, 30.36, -80.84, 35.00], hasCountyPolygons: true },
  { fips: '15', code: 'HI', name: 'Hawaii', labelCoord: [-156.37, 20.63], bbox: [-160.25, 18.91, -154.81, 22.24], hasCountyPolygons: true },
  { fips: '16', code: 'ID', name: 'Idaho', labelCoord: [-114.66, 44.35], bbox: [-117.24, 41.99, -111.04, 49.00], hasCountyPolygons: true },
  { fips: '17', code: 'IL', name: 'Illinois', labelCoord: [-89.19, 40.06], bbox: [-91.51, 36.97, -87.02, 42.51], hasCountyPolygons: true },
  { fips: '18', code: 'IN', name: 'Indiana', labelCoord: [-86.27, 39.90], bbox: [-88.10, 37.77, -84.78, 41.76], hasCountyPolygons: true },
  { fips: '19', code: 'IA', name: 'Iowa', labelCoord: [-93.50, 42.08], bbox: [-96.64, 40.38, -90.14, 43.50], hasCountyPolygons: true },
  { fips: '20', code: 'KS', name: 'Kansas', labelCoord: [-98.38, 38.48], bbox: [-102.05, 36.99, -94.59, 40.00], hasCountyPolygons: true },
  { fips: '21', code: 'KY', name: 'Kentucky', labelCoord: [-85.29, 37.53], bbox: [-89.57, 36.50, -81.96, 39.15], hasCountyPolygons: true },
  { fips: '22', code: 'LA', name: 'Louisiana', labelCoord: [-91.99, 31.07], bbox: [-94.04, 28.93, -88.82, 33.02], hasCountyPolygons: true },
  { fips: '23', code: 'ME', name: 'Maine', labelCoord: [-69.24, 45.37], bbox: [-71.08, 43.06, -66.95, 47.46], hasCountyPolygons: true },
  { fips: '24', code: 'MD', name: 'Maryland', labelCoord: [-76.79, 39.05], bbox: [-79.49, 37.91, -75.05, 39.72], hasCountyPolygons: true },
  { fips: '25', code: 'MA', name: 'Massachusetts', labelCoord: [-71.81, 42.26], bbox: [-73.51, 41.24, -69.93, 42.89], hasCountyPolygons: true },
  { fips: '26', code: 'MI', name: 'Michigan', labelCoord: [-85.41, 44.35], bbox: [-90.42, 41.70, -82.41, 48.24], hasCountyPolygons: true },
  { fips: '27', code: 'MN', name: 'Minnesota', labelCoord: [-94.30, 46.28], bbox: [-97.24, 43.50, -89.49, 49.38], hasCountyPolygons: true },
  { fips: '28', code: 'MS', name: 'Mississippi', labelCoord: [-89.66, 32.74], bbox: [-91.66, 30.17, -88.10, 34.99], hasCountyPolygons: true },
  { fips: '29', code: 'MO', name: 'Missouri', labelCoord: [-92.46, 38.36], bbox: [-95.77, 35.99, -89.10, 40.61], hasCountyPolygons: true },
  { fips: '30', code: 'MT', name: 'Montana', labelCoord: [-109.63, 47.05], bbox: [-116.05, 44.36, -104.04, 49.00], hasCountyPolygons: true },
  { fips: '31', code: 'NE', name: 'Nebraska', labelCoord: [-99.80, 41.53], bbox: [-104.05, 40.00, -95.31, 43.00], hasCountyPolygons: true },
  { fips: '32', code: 'NV', name: 'Nevada', labelCoord: [-116.65, 39.33], bbox: [-120.00, 35.00, -114.04, 42.00], hasCountyPolygons: true },
  { fips: '33', code: 'NH', name: 'New Hampshire', labelCoord: [-71.58, 43.68], bbox: [-72.56, 42.70, -70.70, 45.31], hasCountyPolygons: true },
  { fips: '34', code: 'NJ', name: 'New Jersey', labelCoord: [-74.67, 40.19], bbox: [-75.56, 38.93, -73.89, 41.36], hasCountyPolygons: true },
  { fips: '35', code: 'NM', name: 'New Mexico', labelCoord: [-106.11, 34.41], bbox: [-109.05, 31.33, -103.00, 37.00], hasCountyPolygons: true },
  { fips: '36', code: 'NY', name: 'New York', labelCoord: [-75.52, 42.95], bbox: [-79.76, 40.50, -71.86, 45.01], hasCountyPolygons: true },
  { fips: '37', code: 'NC', name: 'North Carolina', labelCoord: [-79.39, 35.56], bbox: [-84.32, 33.84, -75.46, 36.59], hasCountyPolygons: true },
  { fips: '38', code: 'ND', name: 'North Dakota', labelCoord: [-100.47, 47.45], bbox: [-104.05, 45.94, -96.55, 49.00], hasCountyPolygons: true },
  { fips: '39', code: 'OH', name: 'Ohio', labelCoord: [-82.79, 40.29], bbox: [-84.82, 38.40, -80.52, 41.98], hasCountyPolygons: true },
  { fips: '40', code: 'OK', name: 'Oklahoma', labelCoord: [-97.51, 35.59], bbox: [-103.00, 33.62, -94.43, 37.00], hasCountyPolygons: true },
  { fips: '41', code: 'OR', name: 'Oregon', labelCoord: [-120.55, 43.93], bbox: [-124.57, 41.99, -116.46, 46.29], hasCountyPolygons: true },
  { fips: '42', code: 'PA', name: 'Pennsylvania', labelCoord: [-77.80, 40.88], bbox: [-80.52, 39.72, -74.69, 42.27], hasCountyPolygons: true },
  { fips: '44', code: 'RI', name: 'Rhode Island', labelCoord: [-71.56, 41.68], bbox: [-71.86, 41.15, -71.12, 42.02], hasCountyPolygons: true },
  { fips: '45', code: 'SC', name: 'South Carolina', labelCoord: [-80.90, 33.92], bbox: [-83.35, 32.03, -78.54, 35.22], hasCountyPolygons: true },
  { fips: '46', code: 'SD', name: 'South Dakota', labelCoord: [-100.23, 44.44], bbox: [-104.06, 42.48, -96.44, 45.95], hasCountyPolygons: true },
  { fips: '47', code: 'TN', name: 'Tennessee', labelCoord: [-86.35, 35.86], bbox: [-90.31, 34.98, -81.65, 36.68], hasCountyPolygons: true },
  { fips: '48', code: 'TX', name: 'Texas', labelCoord: [-99.34, 31.48], bbox: [-106.65, 25.84, -93.51, 36.50], hasCountyPolygons: true },
  { fips: '49', code: 'UT', name: 'Utah', labelCoord: [-111.67, 39.32], bbox: [-114.05, 37.00, -109.04, 42.00], hasCountyPolygons: true },
  { fips: '50', code: 'VT', name: 'Vermont', labelCoord: [-72.66, 44.07], bbox: [-73.44, 42.73, -71.47, 45.02], hasCountyPolygons: true },
  { fips: '51', code: 'VA', name: 'Virginia', labelCoord: [-78.85, 37.52], bbox: [-83.68, 36.54, -75.24, 39.47], hasCountyPolygons: true },
  { fips: '53', code: 'WA', name: 'Washington', labelCoord: [-120.44, 47.38], bbox: [-124.76, 45.54, -116.92, 49.00], hasCountyPolygons: true },
  { fips: '54', code: 'WV', name: 'West Virginia', labelCoord: [-80.62, 38.64], bbox: [-82.64, 37.20, -77.72, 40.64], hasCountyPolygons: true },
  { fips: '55', code: 'WI', name: 'Wisconsin', labelCoord: [-90.01, 44.63], bbox: [-92.89, 42.49, -86.81, 47.08], hasCountyPolygons: true },
  { fips: '56', code: 'WY', name: 'Wyoming', labelCoord: [-107.55, 43.00], bbox: [-111.06, 40.99, -104.05, 45.01], hasCountyPolygons: true },
  { fips: '66', code: 'GU', name: 'Guam', labelCoord: [144.79, 13.44], bbox: [144.61, 13.23, 144.96, 13.66], hasCountyPolygons: false },
  { fips: '69', code: 'MP', name: 'Northern Mariana Islands', labelCoord: [145.75, 15.18], bbox: [145.09, 14.11, 145.87, 15.29], hasCountyPolygons: false },
  { fips: '72', code: 'PR', name: 'Puerto Rico', labelCoord: [-66.48, 18.22], bbox: [-67.95, 17.88, -65.22, 18.52], hasCountyPolygons: true },
  { fips: '78', code: 'VI', name: 'U.S. Virgin Islands', labelCoord: [-64.80, 18.00], bbox: [-65.10, 17.67, -64.56, 18.42], hasCountyPolygons: false },
] as const;

export const STATE_BY_FIPS: Record<string, StateReference> = Object.fromEntries(
  US_STATES.map((s) => [s.fips, s]),
);

export const STATE_BY_CODE: Record<string, StateReference> = Object.fromEntries(
  US_STATES.map((s) => [s.code, s]),
);
