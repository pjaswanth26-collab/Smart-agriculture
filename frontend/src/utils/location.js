const USER_LOCATION_KEY = 'user_location'

export const CITY_SUGGESTIONS = [
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567 },
  { name: 'Ludhiana', state: 'Punjab', lat: 30.901, lon: 75.8573 },
  { name: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lon: 75.8577 },
  { name: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lon: 76.9558 },
  { name: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lon: 82.9739 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lon: 79.0882 },
  { name: 'Karnal', state: 'Haryana', lat: 29.6857, lon: 76.9905 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.4867 },
  { name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lon: 75.7873 },
  { name: 'Nashik', state: 'Maharashtra', lat: 19.9975, lon: 73.7898 },
  { name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lon: 72.5714 },
  { name: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lon: 77.4126 },
  { name: 'Patna', state: 'Bihar', lat: 25.5941, lon: 85.1376 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lon: 80.9462 },
  { name: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lon: 76.7794 },
  { name: 'Surat', state: 'Gujarat', lat: 21.1702, lon: 72.8311 },
  { name: 'Vadodara', state: 'Gujarat', lat: 22.3072, lon: 73.1812 },
  { name: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lon: 78.1198 },
  { name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lon: 80.648 },
  { name: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lon: 80.4365 },
  { name: 'Rajkot', state: 'Gujarat', lat: 22.3039, lon: 70.8022 },
  { name: 'Amritsar', state: 'Punjab', lat: 31.634, lon: 74.8723 },
  { name: 'Meerut', state: 'Uttar Pradesh', lat: 28.9845, lon: 77.7064 },
  { name: 'Kolhapur', state: 'Maharashtra', lat: 16.705, lon: 74.2433 },
  { name: 'Satara', state: 'Maharashtra', lat: 17.6805, lon: 74.0183 },
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lon: 80.2707 },
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lon: 72.8777 },
  { name: 'New Delhi', state: 'Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lon: 88.3639 },
]

export function saveUserLocation({ city, lat = null, lon = null }) {
  const cleanCity = (city || '').trim()
  if (!cleanCity && (lat === null || lon === null)) return
  localStorage.setItem(
    USER_LOCATION_KEY,
    JSON.stringify({
      city: cleanCity,
      lat,
      lon,
      updatedAt: new Date().toISOString(),
    }),
  )
}

export function getSavedUserLocation() {
  try {
    const raw = localStorage.getItem(USER_LOCATION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || (!parsed.city && (parsed.lat == null || parsed.lon == null))) return null
    return parsed
  } catch {
    return null
  }
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function findNearestKnownCity(lat, lon) {
  let best = CITY_SUGGESTIONS[0]
  let bestDist = Infinity
  for (const item of CITY_SUGGESTIONS) {
    const dist = haversineKm(lat, lon, item.lat, item.lon)
    if (dist < bestDist) {
      bestDist = dist
      best = item
    }
  }
  return best.name
}

export async function detectCurrentCity() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported by this browser.')
  }

  const position = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000,
    })
  })

  const lat = Number(position.coords.latitude.toFixed(4))
  const lon = Number(position.coords.longitude.toFixed(4))

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    )
    clearTimeout(timer)

    if (response.ok) {
      const data = await response.json()
      const addr = data?.address || {}
      const detected =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.state_district ||
        addr.county
      if (detected) {
        return { city: detected, lat, lon, source: 'gps' }
      }
    }
  } catch {
    // Fall back to nearest known city when reverse geocoding is offline/blocked
  }

  return {
    city: findNearestKnownCity(lat, lon),
    lat,
    lon,
    source: 'gps-nearest',
  }
}
