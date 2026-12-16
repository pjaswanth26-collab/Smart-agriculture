import React, { useEffect, useState } from 'react'
import { ExternalLink, Landmark, Search } from 'lucide-react'
import { fetchSchemes, getErrorMessage } from '../api/client'

export default function GovernmentSchemes() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [schemes, setSchemes] = useState([])
  const [notice, setNotice] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [reviewedThrough, setReviewedThrough] = useState(null)
  const [error, setError] = useState('')

  const loadSchemes = async (params = {}) => {
    setError('')
    try {
      const res = await fetchSchemes(params)
      setSchemes(res.schemes || [])
      setNotice(res.eligibility_notice || '')
      setSourceNote(res.source_note || '')
      setReviewedThrough(res.reviewed_through || null)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  useEffect(() => {
    loadSchemes()
  }, [])

  const filtered = schemes.filter((s) => {
    if (category && s.category !== category) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      s.name.toLowerCase().includes(q) ||
      s.benefits.toLowerCase().includes(q) ||
      s.eligibility.toLowerCase().includes(q)
    )
  })

  const categories = [...new Set(schemes.map((s) => s.category))]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Government Schemes & Farmer Assistance</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Reference listings for Indian agricultural support schemes with links to official portals.
        </p>
      </div>

      {(notice || sourceNote) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100">
          <p>{sourceNote}</p>
          {reviewedThrough && <p className="mt-1">Reference content reviewed through: {reviewedThrough}.</p>}
          {notice && <p className="mt-1">{notice}</p>}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search schemes (PM-KISAN, insurance, drip, soil)..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="form-control-contrast rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark size={18} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{s.name}</h2>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {s.category}
                </span>
              </div>

              <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                <p><strong>Potentially Eligible:</strong> {s.eligibility}</p>
                <p><strong>Benefits:</strong> {s.benefits}</p>
                <p><strong>Required Documents:</strong> {s.required_documents.join(', ')}</p>
                <p><strong>How to Apply:</strong> {s.application_procedure}</p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
              <span className="text-slate-500 dark:text-zinc-400">Reference reviewed: {s.last_verified}</span>
              <a
                href={s.official_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Official Portal
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
