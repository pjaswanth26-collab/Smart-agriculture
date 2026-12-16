import React from 'react'

export default function MetricCards({ items }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{item.value}</p>
                {item.subtext && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{item.subtext}</p>
                )}
              </div>
              {Icon && (
                <div
                  className={`rounded-xl p-2.5 ${
                    item.accentClass ||
                    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
