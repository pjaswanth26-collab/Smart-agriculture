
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
  Leaf,
  Sparkles,
  Activity,
  Settings,
  BarChart3,
  Bell,
} from 'lucide-react'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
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
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col border-r border-emerald-100/10 bg-[#0A2B20] text-emerald-50 transition-transform duration-300 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile heading */}
        <div className="flex h-[76px] items-center justify-between border-b border-emerald-100/10 px-5 lg:hidden">
          <div className="flex items-center gap-2">
            <Sprout size={20} className="text-[#B7D88B]" />
            <span className="font-extrabold text-[#E4EEDC]">
              AgroNexa Menu
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-emerald-100/70 transition hover:bg-emerald-100/10"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-7">
          <p className="mb-4 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-100/35">
            Main Menu
          </p>

          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/dashboard'}
              onClick={onClose}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-semibold transition-all duration-200 ${
                  isActive
                    ? 'border border-emerald-200/10 bg-[#174C36] text-[#D9EAC7] shadow-md shadow-black/10'
                    : 'text-emerald-100/60 hover:bg-[#103B2B] hover:text-[#E4EEDC]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={18}
                    className={`shrink-0 transition-transform group-hover:scale-110 ${
                      isActive ? 'text-[#B7D88B]' : 'text-emerald-100/45'
                    }`}
                  />

                  <span>{label}</span>

                  {isActive && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#B7D88B]" />
                  )}
                </>
              )}
            </NavLink>
          ))}

          <div className="mb-4 mt-8 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-100/35">
            Insights
          </div>

          <div className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-medium text-emerald-100/35">
            <BarChart3 size={18} />
            <span>Analytics</span>
            <span className="ml-auto text-[9px]">Coming soon</span>
          </div>

          <div className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-medium text-emerald-100/35">
            <Bell size={18} />
            <span>Alerts</span>
            <span className="ml-auto text-[9px]">Coming soon</span>
          </div>

          <div className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-medium text-emerald-100/35">
            <Settings size={18} />
            <span>Settings</span>
            <span className="ml-auto text-[9px]">Coming soon</span>
          </div>
        </nav>

        {/* Smart farming card */}
        <div className="m-4 rounded-2xl border border-emerald-200/10 bg-gradient-to-br from-[#174C36] to-[#103323] p-4">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-100/10 bg-emerald-100/10 text-[#B7D88B]">
            <Sparkles size={18} />
          </div>

          <p className="text-sm font-bold text-[#E4EEDC]">
            Smart Farming Insights
          </p>

          <p className="mt-2 text-[11px] leading-5 text-emerald-100/55">
            Make informed agricultural decisions with crop insights,
            soil guidance and weather information.
          </p>

          <div className="mt-4 flex items-center gap-2 border-t border-emerald-100/10 pt-3 text-[10px] font-semibold text-[#B7D88B]">
            <Leaf size={13} />
            Growing a smarter future
          </div>
        </div>
      </aside>
    </>
  )
}
