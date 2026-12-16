
import React, { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes
} from 'react-router-dom'

import { fetchHealth, fetchCurrentUser, logoutUser } from './api/client'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'

import Login from './pages/Login'
import PasswordRecovery from './pages/PasswordRecovery'
import Register from './pages/Register'

import CropManagement from './pages/CropManagement'
import CropRecommendation from './pages/CropRecommendation'
import Dashboard from './pages/Dashboard'
import DiseaseScreening from './pages/DiseaseScreening'
import FarmManagement from './pages/FarmManagement'
import FertilizerGuidance from './pages/FertilizerGuidance'
import WeatherIrrigation from './pages/WeatherIrrigation'
import AgroNexaAI from './pages/AgroNexaAI'
import GovernmentSchemes from './pages/GovernmentSchemes'
import MarketIntelligence from './pages/MarketIntelligence'
import Notifications from './pages/Notifications'
import ReportsHistory from './pages/ReportsHistory'
import Settings from './pages/Settings'
import SmartIrrigation from './pages/SmartIrrigation'

function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [health, setHealth] = useState(null)
  const [staleData, setStaleData] = useState(null)

  useEffect(() => {
    const onStale = (event) => setStaleData(event.detail || {})
    const onFresh = () => setStaleData(null)
    window.addEventListener('agronexa:stale-data', onStale)
    window.addEventListener('agronexa:fresh-data', onFresh)
    return () => {
      window.removeEventListener('agronexa:stale-data', onStale)
      window.removeEventListener('agronexa:fresh-data', onFresh)
    }
  }, [])

  useEffect(() => {
    let mounted = true

    const loadHealth = async () => {
      try {
        const res = await fetchHealth()
        if (mounted) setHealth(res)
      } catch {
        if (mounted) {
          setHealth({
            status: 'offline',
            database_connected: false
          })
        }
      }
    }

    loadHealth()
    const timer = setInterval(loadHealth, 15000)

    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        onMenuToggle={() => setSidebarOpen(prev => !prev)}
        health={health}
        onLogout={() => { logoutUser(); window.location.replace('/login') }}
      />

      {staleData && (
        <div role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
          Connection unavailable for {staleData.endpoint}; showing saved data from {staleData.savedAt ? new Date(staleData.savedAt).toLocaleString() : 'an earlier session'}.
        </div>
      )}

      <div className="flex flex-1">
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Routes>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/farms" element={<FarmManagement />} />
              <Route path="/crops" element={<CropManagement />} />
              <Route path="/recommend-crop" element={<CropRecommendation />} />
              <Route path="/fertilizer-guidance" element={<FertilizerGuidance />} />
              <Route path="/disease-screening" element={<DiseaseScreening />} />
              <Route path="/weather-irrigation" element={<WeatherIrrigation />} />
              <Route path="/ai-assistant" element={<AgroNexaAI />} />
              <Route path="/smart-irrigation" element={<SmartIrrigation />} />
              <Route path="/market-intelligence" element={<MarketIntelligence />} />
              <Route path="/schemes" element={<GovernmentSchemes />} />
              <Route path="/reports" element={<ReportsHistory />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  )
}

function ProtectedDashboard() {
  const [state, setState] = useState('checking')
  useEffect(() => {
    let active = true
    if (!localStorage.getItem('access_token')) { setState('denied'); return }
    fetchCurrentUser().then(() => { if (active) setState('allowed') }).catch(error => {
      if (!active) return
      if (error?.response?.status === 401) { logoutUser(); setState('denied') }
      else setState('offline')
    })
    return () => { active = false }
  }, [])
  if (state === 'denied') return <Navigate to="/login" replace />
  if (state === 'checking') return <p className="p-6">Checking session...</p>
  if (state === 'offline') return <div className="p-6">Cannot verify session. Check the backend and <button className="underline" onClick={() => window.location.reload()}>retry</button>.</div>
  return <DashboardLayout />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<PasswordRecovery />} />
        <Route path="/reset-password" element={<PasswordRecovery />} />
        <Route path="/register" element={<Register />} />
        <Route path="/*" element={<ProtectedDashboard />} />
      </Routes>
    </BrowserRouter>
  )
}
