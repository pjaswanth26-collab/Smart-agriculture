
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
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
  (await apiClient.get('/api/farms', { params: search ? { search } : {} })).data

export const createFarm = async (payload) =>
  (await apiClient.post('/api/farms', payload)).data

export const deleteFarm = async (farmId) =>
  (await apiClient.delete(`/api/farms/${farmId}`)).data

// Crops
export const fetchCrops = async (params = {}) =>
  (await apiClient.get('/api/crops', { params })).data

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

  return (await apiClient.get('/api/weather', { params })).data
}

// History
export const fetchHistory = async (params = {}) =>
  (await apiClient.get('/api/history', { params })).data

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
export const logoutUser = () => { localStorage.removeItem('access_token'); localStorage.removeItem('user') }
