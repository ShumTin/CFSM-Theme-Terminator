export const regions = __REGIONS__

/**
 * @param {string} code
 * @returns {import('./locations').Location | null}
 */
export function coordinates(code) {
  const point = regions[code]?.latlng
  return Array.isArray(point) ? { code, lat: point[0], lon: point[1], isRegionCenter: true } : null
}
