import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  Bell,
  Bot,
  CloudRain,
  Droplets,
  FileText,
  FlaskConical,
  Landmark,
  LayoutDashboard,
  MapPin,
  ScanSearch,
  Settings,
  Sprout,
  Store,
  Wheat,
  X,
} from 'lucide-react'

const NAV_SECTIONS = [
  {
    title: 'Core & AI',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/ai-assistant', label: 'AgroNexa AI', icon: Bot },
      { to: '/disease-screening', label: 'AI Plant Doctor', icon: ScanSearch },
    ],
  },
  {
    title: 'Weather & Agronomy',
    items: [
      { to: '/weather-irrigation', label: 'Live Weather', icon: CloudRain },
      { to: '/smart-irrigation', label: 'Smart Irrigation', icon: Droplets },
      { to: '/recommend-crop', label: 'Crop Recommendation', icon: Sprout },
      { to: '/fertilizer-guidance', label: 'Soil & Fertilizer', icon: FlaskConical },
    ],
  },
  {
    title: 'Farm & Market',
    items: [
      { to: '/farms', label: 'My Farms', icon: MapPin },
      { to: '/crops', label: 'Crop Records', icon: Wheat },
      { to: '/market-intelligence', label: 'Market Intelligence', icon: Store },
      { to: '/schemes', label: 'Government Schemes', icon: Landmark },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/reports', label: 'Reports & History', icon: FileText },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white text-slate-800 transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-zinc-800 lg:hidden">
          <div className="flex items-center gap-2">
            <Sprout size={20} className="text-emerald-700 dark:text-emerald-400" />
            <span className="font-bold">AgroNexa 3.0</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/dashboard'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-emerald-700 text-white shadow-sm dark:bg-emerald-600'
                          : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                      }`
                    }
                  >
                    <Icon size={17} className="shrink-0" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="m-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <p className="font-bold">AgroNexa 3.0 AI</p>
          <p className="mt-1 text-[11px] leading-relaxed opacity-85">
            Intelligent Farming. Healthier Crops. Better Tomorrow.
          </p>
        </div>
      </aside>
    </>
  )
}
