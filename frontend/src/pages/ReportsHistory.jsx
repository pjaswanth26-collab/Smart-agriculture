import React, { useEffect, useState } from 'react'
import { Download, FileText, Printer } from 'lucide-react'
import { fetchHistory, fetchPlantReports, fetchSoilReports, getErrorMessage } from '../api/client'

export default function ReportsHistory() {
  const [tab, setTab] = useState('plant')
  const [plantReports, setPlantReports] = useState([])
  const [soilReports, setSoilReports] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadAll = async () => {
      setLoading(true)
      try {
        const [p, s, h] = await Promise.all([
          fetchPlantReports(20),
          fetchSoilReports(20),
          fetchHistory({ limit: 30 }),
        ])
        if (!active) return
        setPlantReports(p)
        setSoilReports(s)
        setHistory(h)
        // Cache latest reports offline for low-internet access
        localStorage.setItem('agronexa_cached_reports', JSON.stringify({ plant: p, soil: s, updatedAt: new Date().toISOString() }))
      } catch (err) {
        if (!active) return
        const cached = localStorage.getItem('agronexa_cached_reports')
        if (cached) {
          const parsed = JSON.parse(cached)
          setPlantReports(parsed.plant || [])
          setSoilReports(parsed.soil || [])
          setError(`Offline mode: showing cached reports from ${new Date(parsed.updatedAt).toLocaleString()}`)
        } else {
          setError(getErrorMessage(err))
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    loadAll()
    return () => {
      active = false
    }
  }, [])

  const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports & History</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Access stored Plant Doctor A–Z reports, Soil Health reports, and offline-cached history.
          </p>
        </div>

        <div className="no-print flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Printer size={14} />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={() => downloadJson({ plantReports, soilReports, history }, 'agronexa-reports.json')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Download size={14} />
            Export JSON
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {error}
        </div>
      )}

      <div className="no-print flex gap-2 border-b border-slate-200 pb-2 dark:border-zinc-800">
        {[
          { id: 'plant', label: `Plant Reports (${plantReports.length})` },
          { id: 'soil', label: `Soil Reports (${soilReports.length})` },
          { id: 'all', label: `All Activity (${history.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === t.id
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading reports...</p>
      ) : tab === 'plant' ? (
        <div className="space-y-3">
          {plantReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-zinc-700">
              No Plant Doctor reports recorded yet.
            </div>
          ) : (
            plantReports.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {r.plant_name} — {r.disease_name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {r.scientific_name} · Part: {r.plant_part} · {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {r.health_status} ({r.confidence}%)
                  </span>
                </div>
                {r.followups?.length > 0 && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
                    Follow-ups logged: {r.followups.length} (Latest: {r.followups[r.followups.length - 1].observed_change})
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'soil' ? (
        <div className="space-y-3">
          {soilReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-zinc-700">
              No Soil Health reports recorded yet.
            </div>
          ) : (
            soilReports.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{s.crop_name} Soil Test</h3>
                  <span className="text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                  N: {s.N} | P: {s.P} | K: {s.K} | pH: {s.ph}
                  {s.ec != null ? ` | EC: ${s.ec} dS/m` : ''}
                </p>
                <p className="mt-2 text-xs text-slate-700 dark:text-zinc-200">{s.summary}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          {history.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No advisory activity yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-zinc-800"
                >
                  <div className="flex items-center gap-2">
                    <FileText size={14} className="text-emerald-700 dark:text-emerald-400" />
                    <span className="font-bold uppercase text-emerald-800 dark:text-emerald-300">{h.module_type}</span>
                    <span className="text-slate-800 dark:text-zinc-100">{h.prediction_output}</span>
                  </div>
                  <span className="text-slate-500">{new Date(h.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
