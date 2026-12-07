import React, { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { fetchHealth } from './api/client'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import CropManagement from './pages/CropManagement'
import CropRecommendation from './pages/CropRecommendation'
import Dashboard from './pages/Dashboard'
import DiseaseScreening from './pages/DiseaseScreening'
import FarmManagement from './pages/FarmManagement'
import FertilizerGuidance from './pages/FertilizerGuidance'
import WeatherIrrigation from './pages/WeatherIrrigation'

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [health, setHealth] = useState(null)

  useEffect(() => {
    let mounted = true
    const loadHealth = async () => {
      try {
        const res = await fetchHealth()
        if (mounted) setHealth(res)
      } catch {
        if (mounted) setHealth({ status: 'offline', database_connected: false })
      }
    }
    loadHealth()
    return () => {
      mounted = false
    }
  }, [])

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Navbar onMenuToggle={() => setSidebarOpen((prev) => !prev)} health={health} />

        <div className="flex flex-1">
          <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-6xl">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/farms" element={<FarmManagement />} />
                <Route path="/crops" element={<CropManagement />} />
                <Route path="/recommend-crop" element={<CropRecommendation />} />
                <Route path="/fertilizer-guidance" element={<FertilizerGuidance />} />
                <Route path="/disease-screening" element={<DiseaseScreening />} />
                <Route path="/weather-irrigation" element={<WeatherIrrigation />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
    </BrowserRouter>
  )
}
