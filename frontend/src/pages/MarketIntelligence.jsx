import React, { useEffect, useState } from 'react'
import { ExternalLink, Search, Store } from 'lucide-react'
import { fetchMarketPrices, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'

export default function MarketIntelligence() {
  const [commodity, setCommodity] = useState('')
  const [stateFilter, setStateFilter] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadMarket = async (params = {}) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchMarketPrices(params)
      setData(res)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMarket()
  }, [])

  const handleSearch = (e) => {
    e.preventDefault()
    loadMarket({
      commodity: commodity.trim() || undefined,
      state: stateFilter.trim() || undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Agricultural Market Intelligence</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Official AGMARKNET / e-NAM mandi price discovery — no fabricated prices.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row"
      >
        <input
          type="text"
          value={commodity}
          onChange={(e) => setCommodity(e.target.value)}
          placeholder="Commodity (e.g., Wheat, Tomato, Onion)..."
          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
        />
        <input
          type="text"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          placeholder="State (e.g., Maharashtra, Punjab)..."
          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          <Search size={16} />
          {loading ? 'Fetching...' : 'Search Mandi Prices'}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {data && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Store size={18} className="text-emerald-700 dark:text-emerald-400" />
                {data.source}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {data.status === 'live' ? 'Live provider response' : data.status === 'not_configured' ? 'Live provider not configured' : 'Provider temporarily unavailable'}
                {data.fetched_at ? ` · Checked ${new Date(data.fetched_at).toLocaleString()}` : ''}
                {' · '}{data.units} · {data.message}
              </p>
            </div>
            <div className="flex gap-2">
              {data.official_portals?.map((p) => (
                <a
                  key={p.url}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-zinc-700 dark:text-emerald-400 dark:hover:bg-zinc-800"
                >
                  {p.name}
                  <ExternalLink size={12} />
                </a>
              ))}
            </div>
          </div>

          {data.records?.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-zinc-700 dark:text-zinc-400">
                    <th className="py-2 pr-4">Commodity</th>
                    <th className="py-2 pr-4">Market / District</th>
                    <th className="py-2 pr-4">Min (₹/q)</th>
                    <th className="py-2 pr-4">Max (₹/q)</th>
                    <th className="py-2 pr-4">Modal (₹/q)</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {data.records.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">
                        {r.commodity} {r.variety ? `(${r.variety})` : ''}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700 dark:text-zinc-300">
                        {r.market}, {r.district}, {r.state}
                      </td>
                      <td className="py-2.5 pr-4">{r.min_price}</td>
                      <td className="py-2.5 pr-4">{r.max_price}</td>
                      <td className="py-2.5 pr-4 font-bold text-emerald-700 dark:text-emerald-400">
                        {r.modal_price}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">{r.arrival_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-zinc-700 dark:text-zinc-300">
              {data.message}
            </div>
          )}
        </div>
      )}

      <DisclaimerBanner text="Market prices depend on mandi arrivals, grade, and moisture. AgroNexa never guarantees future prices or profits." />
    </div>
  )
}
