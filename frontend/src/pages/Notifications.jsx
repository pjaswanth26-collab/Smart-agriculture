import React, { useEffect, useState } from 'react'
import { Bell, Check, Plus } from 'lucide-react'
import { createNotification, fetchNotifications, getErrorMessage, markNotificationRead } from '../api/client'

export default function Notifications() {
  const [items, setItems] = useState([])
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [permission, setPermission] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  )
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const data = await fetchNotifications()
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  useEffect(() => {
    load()
  }, [])

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) return
    const result = await window.Notification.requestPermission()
    setPermission(result)
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) return
    setError('')
    try {
      await createNotification({ title: title.trim(), message: message.trim(), category: 'reminder', severity: 'info' })
      if (permission === 'granted') {
        new window.Notification(title.trim(), { body: message.trim() })
      }
      setTitle('')
      setMessage('')
      await load()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const handleRead = async (id) => {
    await markNotificationRead(id)
    await load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications & Farm Reminders</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Manage irrigation reminders, plant follow-up alerts, and browser notification permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={requestBrowserPermission}
          disabled={permission === 'granted' || permission === 'unsupported'}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          Browser Alerts: {permission === 'granted' ? 'Enabled' : permission === 'unsupported' ? 'Unsupported' : 'Enable Permission'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-1"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Create Reminder</h2>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder title (e.g., Check Tomato Blight)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
            required
          />
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Details or field plot note..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
            required
          />
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Plus size={16} />
            Save Reminder
          </button>
        </form>

        <div className="space-y-3 lg:col-span-2">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-zinc-700">
              No notifications or reminders yet.
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-sm ${
                  n.is_read
                    ? 'border-slate-200 bg-white/70 opacity-75 dark:border-zinc-800 dark:bg-zinc-900/60'
                    : 'border-emerald-200 bg-white dark:border-emerald-900/60 dark:bg-zinc-900'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell size={18} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">{n.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleRead(n.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
                  >
                    <Check size={12} />
                    Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
