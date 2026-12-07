import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  CloudRain,
  FlaskConical,
  LayoutDashboard,
  MapPin,
  ScanSearch,
  Sprout,
  Wheat,
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/farms', label: 'Farm Management', icon: MapPin },
  { to: '/crops', label: 'Crop Management', icon: Wheat },
  { to: '/recommend-crop', label: 'Crop Recommendation', icon: Sprout },
  { to: '/fertilizer-guidance', label: 'Fertilizer Guidance', icon: FlaskConical },
  { to: '/disease-screening', label: 'Disease Screening', icon: ScanSearch },
  { to: '/weather-irrigation', label: 'Weather & Irrigation', icon: CloudRain },
]

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 lg:hidden">
          <span className="font-bold text-emerald-900">AgroNexa Menu</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Modules
          </p>
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="m-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
          <p className="font-semibold">Decision-Support Mode</p>
          <p className="mt-1 leading-relaxed text-emerald-800/80">
            Designed for farmers & agricultural learners. Always corroborate ML outputs with soil lab tests.
          </p>
        </div>
      </aside>
    </>
  )
}
