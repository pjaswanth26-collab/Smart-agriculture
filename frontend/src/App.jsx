
import React, { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes
} from 'react-router-dom'

import { fetchHealth } from './api/client'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'

import Login from './pages/Login'
import Register from './pages/Register'

import CropManagement from './pages/CropManagement'
import CropRecommendation from './pages/CropRecommendation'
import Dashboard from './pages/Dashboard'
import DiseaseScreening from './pages/DiseaseScreening'
import FarmManagement from './pages/FarmManagement'
import FertilizerGuidance from './pages/FertilizerGuidance'
import WeatherIrrigation from './pages/WeatherIrrigation'

function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [health, setHealth] = useState(null)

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

    return () => {
      mounted = false
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        onMenuToggle={() => setSidebarOpen(prev => !prev)}
        health={health}
      />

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
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/*" element={<DashboardLayout />} />
      </Routes>
    </BrowserRouter>
  )
}
