
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
})

const OFFLINE_CACHE_PREFIX = 'agronexa:offline:'
// Remove reports saved by older builds without an account-specific cache key.
try { localStorage.removeItem('agronexa_cached_reports') } catch { /* Storage can be disabled. */ }

const currentCacheOwner = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null')
    return user?.id ? `user-${user.id}` : null
  } catch {
    return null
  }
}

const notifyCache = (name, detail) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail }))
}

async function cachedRead(path, params = {}, { isPrivate = true } = {}) {
  const session = isPrivate ? localStorage.getItem('access_token') : null
  const owner = isPrivate ? currentCacheOwner() : 'public'
  const cacheKey = owner && (!isPrivate || session)
    ? `${OFFLINE_CACHE_PREFIX}${owner}:${path}:${JSON.stringify(params)}`
    : null
  try {
    const { data } = await apiClient.get(path, { params })
    if (cacheKey && (!isPrivate || session === localStorage.getItem('access_token'))) {
      try { localStorage.setItem(cacheKey, JSON.stringify({ data, saved_at: new Date().toISOString() })) } catch { /* Cache is optional when storage is full or disabled. */ }
    }
    notifyCache('agronexa:fresh-data', { endpoint: path })
    return data
  } catch (error) {
    if (error?.response && error.response.status < 500) throw error
    if (!cacheKey || (isPrivate && session !== localStorage.getItem('access_token'))) throw error
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null')
      if (cached) {
        notifyCache('agronexa:stale-data', { endpoint: path, savedAt: cached.saved_at })
        return cached.data
      }
    } catch { /* Ignore malformed cached values and return the network error. */ }
    throw error
  }
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const getErrorMessage = (error, fallback = 'Request failed. Please verify the backend server is running.') => {
  if (error?.response?.data?.detail) {
    if (Array.isArray(error.response.data.detail)) {
      return error.response.data.detail
        .map((d) => `${d.loc?.slice(-1)[0] || 'Field'}: ${d.msg}`)
        .join('; ')
    }
    return String(error.response.data.detail)
  }
  if (!error?.response) return fallback
  return error?.message || fallback
}

// System Health
export const fetchHealth = async () =>
  (await apiClient.get('/api/health')).data

// Farms
export const fetchFarms = async (search = '') =>
  cachedRead('/api/farms', search ? { search } : {})

export const createFarm = async (payload) =>
  (await apiClient.post('/api/farms', payload)).data

export const deleteFarm = async (farmId) =>
  (await apiClient.delete(`/api/farms/${farmId}`)).data

// Crops
export const fetchCrops = async (params = {}) =>
  cachedRead('/api/crops', params)

export const createCrop = async (payload) =>
  (await apiClient.post('/api/crops', payload)).data

export const deleteCrop = async (cropId) =>
  (await apiClient.delete(`/api/crops/${cropId}`)).data

// ML & Advisory Services
export const recommendCrop = async (payload) =>
  (await apiClient.post('/api/recommend-crop', payload)).data

export const getFertilizerGuidance = async (payload) =>
  (await apiClient.post('/api/fertilizer-guidance', payload)).data

export const detectLeafDisease = async (file) => {
  const formData = new FormData()
  formData.append('file', file)

  const response = await apiClient.post('/api/detect-disease', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })

  return response.data
}

// Weather
export const fetchWeather = async ({ city, lat, lon, save_history = false } = {}) => {
  const params = { save_history }

  if (city) params.city = city

  if (lat !== undefined && lon !== undefined) {
    params.lat = lat
    params.lon = lon
  }

  return save_history ? (await apiClient.get('/api/weather', { params })).data : cachedRead('/api/weather', params, { isPrivate: false })
}

// History
export const fetchHistory = async (params = {}) =>
  cachedRead('/api/history', params)

// Authentication - Register
export const registerUser = async (userData) => {
  const response = await apiClient.post('/api/auth/register', userData)

  localStorage.setItem('access_token', response.data.access_token)
  localStorage.setItem('user', JSON.stringify(response.data.user))

  return response.data
}

// Authentication - Login
export const loginUser = async (userData) => {
  const response = await apiClient.post('/api/auth/login', userData)

  localStorage.setItem('access_token', response.data.access_token)
  localStorage.setItem('user', JSON.stringify(response.data.user))

  return response.data
}

export const fetchCurrentUser = async () => (await apiClient.get('/api/auth/me', { headers: { Authorization: 'Bearer ' + localStorage.getItem('access_token') } })).data
export const logoutUser = () => {
  localStorage.removeItem('access_token')
  localStorage.removeItem('user')
  Object.keys(localStorage).filter(key => key.startsWith(OFFLINE_CACHE_PREFIX)).forEach(key => localStorage.removeItem(key))
}

// AgroNexa 3.0 — AI Plant Doctor (Multimodal & A-Z Reports)
export const analyzePlantDoctor = async (formData) =>
  (
    await apiClient.post('/api/plant-doctor/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 140000,
    })
  ).data

export const fetchPlantReports = async (limit = 20) =>
  cachedRead('/api/plant-doctor/reports', { limit })

export const addPlantFollowup = async (reportId, payload) =>
  (await apiClient.post(`/api/plant-doctor/reports/${reportId}/followup`, payload)).data

// AgroNexa 3.0 — Voice & Chat AI Assistant
export const chatWithAgroNexa = async (payload, signal) =>
  (await apiClient.post('/api/ai/chat', payload, { timeout: 75000, signal })).data

export const fetchSpeechStatus = async (signal) =>
  (await apiClient.get('/api/ai/speech-status', { signal })).data

export const fetchLocalVoiceAudio = async (text, language, signal) =>
  (await apiClient.post('/api/ai/speak', { text, language }, { responseType: 'blob', signal, timeout: 45000 })).data

export const fetchOnlineVoiceAudio = async (text, language, signal) =>
  (await apiClient.post('/api/ai/speak-online', { text, language }, { responseType: 'blob', signal, timeout: 35000 })).data

export async function transcribeVoiceQuestion(audio, language, signal) {
  const form = new FormData()
  form.append('audio', audio, 'question.webm')
  form.append('language', language)
  const response = await apiClient.post('/api/ai/transcribe', form, { signal, timeout: 45000 })
  return response.data.transcript
}

export const fetchAIChatHistory = async (sessionId = 'default', limit = 30) =>
  cachedRead('/api/ai/history', { session_id: sessionId, limit })

// AgroNexa 3.0 — Smart Irrigation (FAO-56)
export const fetchSmartIrrigation = async (payload) =>
  (await apiClient.post('/api/irrigation/advise', payload)).data

export const fetchIrrigationHistory = async (limit = 15) =>
  cachedRead('/api/irrigation/history', { limit })

// AgroNexa 3.0 — Advanced Soil Reports
export const createSoilReport = async (payload) =>
  (await apiClient.post('/api/soil-reports', payload)).data

export const fetchSoilReports = async (limit = 15) =>
  cachedRead('/api/soil-reports', { limit })

// AgroNexa 3.0 — Market, Schemes, Knowledge, Notifications & System
export const fetchMarketPrices = async (params = {}) =>
  cachedRead('/api/market/prices', params, { isPrivate: false })

export const fetchSchemes = async (params = {}) =>
  cachedRead('/api/schemes', params, { isPrivate: false })

export const searchKnowledge = async (q, top_k = 3) =>
  cachedRead('/api/knowledge/search', { q, top_k }, { isPrivate: false })

export const fetchNotifications = async () =>
  cachedRead('/api/notifications')

export const createNotification = async (payload) =>
  (await apiClient.post('/api/notifications', payload)).data

export const markNotificationRead = async (id) =>
  (await apiClient.patch(`/api/notifications/${id}/read`)).data

export const fetchHardwareProfile = async () =>
  cachedRead('/api/system/hardware', {}, { isPrivate: false })

export const exportSystemData = async () =>
  (await apiClient.get('/api/system/export')).data
