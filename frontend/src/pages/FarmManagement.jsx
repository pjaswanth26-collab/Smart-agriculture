import React, { useEffect, useState } from 'react'
import { MapPin, Plus, Search, Trash2 } from 'lucide-react'
import { createFarm, deleteFarm, fetchFarms, getErrorMessage } from '../api/client'

const SOIL_TYPES = ['Alluvial', 'Black Cotton', 'Red Loamy', 'Laterite', 'Sandy Loam', 'Clay Loam']

export default function FarmManagement() {
  const [farms, setFarms] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    farmer_name: '',
    farm_name: '',
    location: '',
    area_acres: '',
    soil_type: '',
  })
  const [formErrors, setFormErrors] = useState({})

  const loadFarms = async () => {
    setLoading(true)
    try {
      const data = await fetchFarms()
      setFarms(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFarms()
  }, [])

  const validate = () => {
    const errs = {}
    if (form.farmer_name.trim().length < 2) errs.farmer_name = 'Enter farmer name (min 2 characters).'
    if (form.farm_name.trim().length < 2) errs.farm_name = 'Enter farm name (min 2 characters).'
    if (form.location.trim().length < 2) errs.location = 'Enter village, district, or city.'
    if (!SOIL_TYPES.includes(form.soil_type)) errs.soil_type = 'Choose a soil type.'
    const acres = Number(form.area_acres)
    if (!form.area_acres || Number.isNaN(acres) || acres <= 0) {
      errs.area_acres = 'Area must be a positive number of acres.'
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
      await createFarm({
        farmer_name: form.farmer_name.trim(),
        farm_name: form.farm_name.trim(),
        location: form.location.trim(),
        area_acres: Number(form.area_acres),
        soil_type: form.soil_type,
      })
      setForm({ farmer_name: '', farm_name: '', location: '', area_acres: '', soil_type: '' })
      setFormErrors({})
      setSuccess('Farm registered successfully.')
      await loadFarms()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (farmId, farmName) => {
    if (!window.confirm(`Delete farm "${farmName}" and all linked seasonal crops?`)) return
    setError('')
    try {
      await deleteFarm(farmId)
      setSuccess(`Deleted "${farmName}".`)
      await loadFarms()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const filteredFarms = farms.filter((f) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      f.farm_name.toLowerCase().includes(q) ||
      f.farmer_name.toLowerCase().includes(q) ||
      f.location.toLowerCase().includes(q) ||
      f.soil_type.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Farm Management</h1>
        <p className="text-sm text-slate-500">
          Register farm plots with soil profiles and manage acreage records.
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
        {/* Add Farm Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 lg:col-span-1"
          noValidate
        >
          <div className="mb-4 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">Register New Farm</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">Farmer / Owner Name</label>
              <input
                type="text"
                value={form.farmer_name}
                onChange={(e) => setForm({ ...form, farmer_name: e.target.value })}
                placeholder="e.g., Ramesh Kulkarni"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm form-control-contrast"
              />
              {formErrors.farmer_name && <p className="mt-1 text-xs text-rose-600">{formErrors.farmer_name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">Farm Name</label>
              <input
                type="text"
                value={form.farm_name}
                onChange={(e) => setForm({ ...form, farm_name: e.target.value })}
                placeholder="e.g., Sahyadri Plot A"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm form-control-contrast"
              />
              {formErrors.farm_name && <p className="mt-1 text-xs text-rose-600">{formErrors.farm_name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g., Baramati, Pune"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm form-control-contrast"
              />
              {formErrors.location && <p className="mt-1 text-xs text-rose-600">{formErrors.location}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">Area (Acres)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={form.area_acres}
                  onChange={(e) => setForm({ ...form, area_acres: e.target.value })}
                  placeholder="4.5"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm form-control-contrast"
                />
                {formErrors.area_acres && <p className="mt-1 text-xs text-rose-600">{formErrors.area_acres}</p>}
              </div>

              <div>
                <label htmlFor="farm-soil-type" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">Soil Type</label>
                <select
                  id="farm-soil-type"
                  aria-invalid={Boolean(formErrors.soil_type)}
                  aria-describedby={formErrors.soil_type ? 'farm-soil-type-error' : undefined}
                  required
                  value={form.soil_type}
                  onChange={(e) => setForm({ ...form, soil_type: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm form-control-contrast"
                >
                  <option value="" disabled>Select soil type</option>
                  {SOIL_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {formErrors.soil_type && <p id="farm-soil-type-error" className="mt-1 text-xs text-rose-600 dark:text-rose-300">{formErrors.soil_type}</p>}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Saving Farm...' : 'Add Farm'}
            </button>
          </div>
        </form>

        {/* Farms Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-base font-semibold text-slate-900">
              Saved Farms ({filteredFarms.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search farm, farmer, soil..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm form-control-contrast"
              />
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading farm records...</p>
          ) : filteredFarms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No farms match your filter. Add a farm using the form on the left.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Farm & Farmer</th>
                    <th className="py-2.5 pr-4">Location</th>
                    <th className="py-2.5 pr-4">Soil</th>
                    <th className="py-2.5 pr-4">Acres</th>
                    <th className="py-2.5 pr-4">Crops</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFarms.map((farm) => (
                    <tr key={farm.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{farm.farm_name}</p>
                        <p className="text-xs text-slate-500">{farm.farmer_name}</p>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{farm.location}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {farm.soil_type}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-800">{farm.area_acres}</td>
                      <td className="py-3 pr-4 text-slate-600">{farm.crop_count}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(farm.id, farm.farm_name)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete farm"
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
