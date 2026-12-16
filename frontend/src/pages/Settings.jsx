import React, { useEffect, useState } from 'react'
import { Cpu, Download, Monitor, Moon, Sun, Wifi } from 'lucide-react'
import { exportSystemData, fetchHardwareProfile } from '../api/client'
import { useTheme } from '../context/ThemeContext'

export default function Settings() {
  const { theme, setTheme, lowBandwidth, setLowBandwidth } = useTheme()
  const [perfMode, setPerfMode] = useState(() => localStorage.getItem('agronexa_perf_mode') || 'automatic')
  const [aiMode, setAiMode] = useState(() => localStorage.getItem('agronexa_ai_mode') || 'hybrid')
  const [hardware, setHardware] = useState(null)

  useEffect(() => {
    fetchHardwareProfile()
      .then(setHardware)
      .catch(() => {})
  }, [])

  const handlePerfChange = (mode) => {
    setPerfMode(mode)
    localStorage.setItem('agronexa_perf_mode', mode)
  }

  const handleAiModeChange = (mode) => {
    setAiMode(mode)
    localStorage.setItem('agronexa_ai_mode', mode)
  }

  const handleExportBackup = async () => {
    const data = await exportSystemData()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `agronexa-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">System Settings & Hardware</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Configure appearance, AI execution mode, low-bandwidth support, and data backups.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Theme Appearance */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Appearance Theme</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Choose Light, Dark, or follow your device System default.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-xs font-semibold transition ${
                  theme === id
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Rural / Low-Bandwidth & AI Execution */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Connectivity & AI Execution</h2>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-zinc-800">
            <div className="flex items-center gap-3">
              <Wifi size={18} className="text-emerald-700 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Low-Bandwidth Rural Mode</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Compresses leaf images before upload and reduces background polling.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={lowBandwidth}
              onChange={(e) => setLowBandwidth(e.target.checked)}
              className="h-4 w-4"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Performance Mode</label>
              <select
                value={perfMode}
                onChange={(e) => handlePerfChange(e.target.value)}
                className="form-control-contrast mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              >
                <option value="automatic">Automatic</option>
                <option value="lite">Lite Mode</option>
                <option value="balanced">Balanced Mode</option>
                <option value="high_performance">High Performance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">AI Execution Mode</label>
              <select
                value={aiMode}
                onChange={(e) => handleAiModeChange(e.target.value)}
                className="form-control-contrast mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              >
                <option value="hybrid">Hybrid (Local + Cloud)</option>
                <option value="local">Local AI Only (Private)</option>
                <option value="cloud">Cloud AI Preferred</option>
              </select>
            </div>
          </div>
        </div>

        {/* Universal Hardware Profile */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Cpu size={18} className="text-emerald-700 dark:text-emerald-400" />
            Detected Hardware Compatibility
          </h2>
          {hardware ? (
            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">OS / Arch</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">
                  {hardware.os_name} ({hardware.architecture})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">CPU / RAM</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">
                  {hardware.cpu_cores} cores · {hardware.ram_total_gb} GB
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">Inference Provider</dt>
                <dd className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {hardware.inference_provider}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">Recommended Mode</dt>
                <dd className="font-semibold capitalize text-slate-900 dark:text-white">
                  {hardware.recommended_mode.replace('_', ' ')}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Detecting host hardware...</p>
          )}
        </div>

        {/* Data Export & Backup */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Data Export & Backup</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Download your registered farms, seasonal crops, and advisory history counts as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportBackup}
            className="mt-4 inline-flex items-center justify-center gap-2 self-start rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Download size={14} />
            Download Backup JSON
          </button>
        </div>
      </div>
    </div>
  )
}
