const centers = __REGION_CENTERS__
export function coordinates(code) {
  const point = centers[code]
  return Array.isArray(point) ? { lat: point[0], lon: point[1] } : null
}
