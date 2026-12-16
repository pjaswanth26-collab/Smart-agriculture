import React from 'react'
import { AlertTriangle } from 'lucide-react'

export const MANDATORY_DISCLAIMER_TEXT =
  'Preliminary decision-support guidance only — validate with local agronomic experts and laboratory soil testing before field application.'

export default function DisclaimerBanner({ text = MANDATORY_DISCLAIMER_TEXT, className = '' }) {
  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100 ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <span className="font-semibold">Advisory Disclaimer: </span>
        <span>{text}</span>
      </div>
    </div>
  )
}
