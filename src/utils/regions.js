export const regions = __REGIONS__
export function coordinates(code) {
  const point = regions[code]?.latlng
  return Array.isArray(point) ? { lat: point[0], lon: point[1] } : null
}
