import React, { useEffect, useState } from 'react'
import { Plus, Search, Trash2, Wheat } from 'lucide-react'
import { createCrop, deleteCrop, fetchCrops, fetchFarms, getErrorMessage } from '../api/client'

const SEASONS = ['Kharif', 'Rabi', 'Zaid']
const STATUSES = ['Active', 'Planned', 'Harvested']

export default function CropManagement() {
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [search, setSearch] = useState('')
  const [seasonFilter, setSeasonFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    farm_id: '',
    crop_name: '',
    season: 'Kharif',
    cultivated_area: '',
    status: 'Active',
  })
  const [formErrors, setFormErrors] = useState({})

  const loadData = async () => {
    setLoading(true)
    try {
      const [farmsData, cropsData] = await Promise.all([fetchFarms(), fetchCrops()])
      setFarms(farmsData)
      setCrops(cropsData)
      if (!form.farm_id && farmsData.length > 0) {
        setForm((prev) => ({ ...prev, farm_id: String(farmsData[0].id) }))
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const validate = () => {
    const errs = {}
    if (!form.farm_id) errs.farm_id = 'Please select or register a farm first.'
    if (form.crop_name.trim().length < 2) errs.crop_name = 'Enter a crop name (min 2 characters).'
    const area = Number(form.cultivated_area)
    if (!form.cultivated_area || Number.isNaN(area) || area <= 0) {
      errs.cultivated_area = 'Cultivated area must be greater than 0.'
    }
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    if (!validate()) return

    setSubmitting(true)
    try {
      await createCrop({
        farm_id: Number(form.farm_id),
        crop_name: form.crop_name.trim(),
        season: form.season,
        cultivated_area: Number(form.cultivated_area),
        status: form.status,
      })
      setForm((prev) => ({ ...prev, crop_name: '', cultivated_area: '' }))
      setFormErrors({})
      setSuccess('Seasonal crop assigned to farm.')
      await loadData()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (cropId, cropName) => {
    if (!window.confirm(`Remove crop "${cropName}"?`)) return
    setError('')
    try {
      await deleteCrop(cropId)
      setSuccess(`Removed "${cropName}".`)
      await loadData()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const filteredCrops = crops.filter((c) => {
    if (seasonFilter && c.season !== seasonFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      c.crop_name.toLowerCase().includes(q) ||
      (c.farm_name || '').toLowerCase().includes(q) ||
      c.status.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Crop Management</h1>
        <p className="text-sm text-slate-500">
          Assign seasonal crops (Kharif, Rabi, Zaid) to registered farms and track acreage.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Add Crop Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1"
          noValidate
        >
          <div className="mb-4 flex items-center gap-2">
            <Wheat className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Assign Seasonal Crop</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Select Farm</label>
              <select
                value={form.farm_id}
                onChange={(e) => setForm({ ...form, farm_id: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {farms.length === 0 ? (
                  <option value="">No farms registered yet</option>
                ) : (
                  farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.farm_name} ({f.location})
                    </option>
                  ))
                )}
              </select>
              {formErrors.farm_id && <p className="mt-1 text-xs text-rose-600">{formErrors.farm_id}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Crop Name</label>
              <input
                type="text"
                value={form.crop_name}
                onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
                placeholder="e.g., Rice, Wheat, Chickpea"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              {formErrors.crop_name && <p className="mt-1 text-xs text-rose-600">{formErrors.crop_name}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Season</label>
                <select
                  value={form.season}
                  onChange={(e) => setForm({ ...form, season: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                >
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Cultivated Area (Acres)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={form.cultivated_area}
                onChange={(e) => setForm({ ...form, cultivated_area: e.target.value })}
                placeholder="2.5"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              {formErrors.cultivated_area && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.cultivated_area}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || farms.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Saving Crop...' : 'Assign Crop'}
            </button>
          </div>
        </form>

        {/* Crops Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-base font-semibold text-slate-900">
              Cultivated Crops ({filteredCrops.length})
            </h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={seasonFilter}
                onChange={(e) => setSeasonFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="">All Seasons</option>
                {SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search crop or farm..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading crops...</p>
          ) : filteredCrops.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No crop records found. Register a farm first, then assign a seasonal crop.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Crop</th>
                    <th className="py-2.5 pr-4">Farm</th>
                    <th className="py-2.5 pr-4">Season</th>
                    <th className="py-2.5 pr-4">Area (Acres)</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCrops.map((crop) => (
                    <tr key={crop.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-semibold text-slate-900">{crop.crop_name}</td>
                      <td className="py-3 pr-4 text-slate-700">{crop.farm_name || `Farm #${crop.farm_id}`}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          {crop.season}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{crop.cultivated_area}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {crop.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(crop.id, crop.crop_name)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete crop"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
