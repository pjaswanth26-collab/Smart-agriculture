import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { apiClient, getErrorMessage } from '../api/client'
import './Auth.css'

export default function PasswordRecovery() {
  const location = useLocation()
  const resetting = location.pathname === '/reset-password'
  const token = new URLSearchParams(location.search).get('token')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (resetting && (!token || password !== confirm)) {
      setMessage(!token ? 'Missing reset link' : 'Passwords do not match')
      return
    }
    setBusy(true)
    try {
      const { data } = await apiClient.post(resetting ? '/api/auth/reset-password' : '/api/auth/forgot-password', resetting ? { token, password } : { email })
      setMessage(data.message)
    } catch (error) { setMessage(getErrorMessage(error)) }
    finally { setBusy(false) }
  }
  return <div className="auth-page"><div className="auth-card">
    <h1>{resetting ? 'Reset password' : 'Forgot password'}</h1>
    <form onSubmit={submit}>
      {resetting ? <>
        <label>New password</label><div className="auth-input"><input type="password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></div>
        <label>Confirm password</label><div className="auth-input"><input type="password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
      </> : <><label>Email address</label><div className="auth-input"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></div></>}
      <button className="auth-button" disabled={busy}>{busy ? 'Please wait...' : resetting ? 'Reset password' : 'Send reset link'}</button>
    </form><p role="status">{message}</p><Link to="/login">Back to login</Link>
  </div></div>
}
