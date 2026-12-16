
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Sprout,
  Eye,
  EyeOff,
  User,
  Mail,
  Lock,
  MapPin
} from 'lucide-react'

import { registerUser, getErrorMessage } from '../api/client'
import CityLocationField from '../components/CityLocationField'
import { saveUserLocation } from '../utils/location'
import './Auth.css'

export default function Register() {
  const navigate = useNavigate()

  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('')

  const [coords, setCoords] = useState(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    location: '',
    password: '', confirmPassword: ''
  })

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    })
  }

  const handleRegister = async (e) => {
    e.preventDefault()

    if (loading) return

    if (form.password.length < 8) {
      setMessageType('error')
      setMessage('Password must contain at least 8 characters.')
      return
    }

    if (form.password !== form.confirmPassword) { setMessageType('error'); setMessage('Passwords do not match.'); return }
    setLoading(true)
    setMessage('')

    try {
      await registerUser({
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password
     })

      if (form.location.trim() || coords) {
        saveUserLocation({
          city: form.location.trim(),
          lat: coords?.lat ?? null,
          lon: coords?.lon ?? null,
        })
      }


      setMessageType('success')
      setMessage('Account created successfully! Opening dashboard...')

      setForm({
        name: '',
        email: '',
        location: '',
        password: ''
      })

      setTimeout(() => {
        navigate('/dashboard', { replace: true })
      }, 1200)

    } catch (error) {
      setMessageType('error')
      setMessage(getErrorMessage(error, 'Registration failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">

      <div className="auth-brand">
        <div className="brand-logo">
          <Sprout size={28} />
        </div>
        <span>Agro<span>Nexa</span></span>
      </div>

      <div className="auth-card register-card">

        <div className="auth-icon">
          <Sprout size={30} />
        </div>

        <p className="auth-subtitle">JOIN AGRO NEXA</p>

        <h1>Create your account</h1>

        <p className="auth-description">
          Start your journey towards smarter farming.
        </p>

        <form onSubmit={handleRegister}>

          <label>Full Name</label>

          <div className="auth-input">
            <User size={18} />

            <input
              type="text"
              name="name"
              placeholder="Enter your full name"
              value={form.name}
              onChange={handleChange}
              minLength={2}
              maxLength={120}
              required
            />
          </div>

          <label>Email Address</label>

          <div className="auth-input">
            <Mail size={18} />

            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              maxLength={150}
              required
            />
          </div>

          <CityLocationField
            value={form.location}
            onChange={(nextLoc) => {
              setForm((prev) => ({ ...prev, location: nextLoc }))
              setCoords(null)
            }}
            onLocationResolved={(resolved) => {
              setCoords(
                resolved?.lat != null && resolved?.lon != null
                  ? { lat: resolved.lat, lon: resolved.lon }
                  : null,
              )
            }}
            variant="register"
            autoDetect={true}
            required={true}
            label="Farm Location (City)"
            placeholder="Select city or auto-detect location"
          />

          <label>Password</label>

          <div className="auth-input">
            <Lock size={18} />

            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              placeholder="Create a password"
              value={form.password}
              onChange={handleChange}
              minLength={8}
              maxLength={128}
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <label>Confirm Password</label>
          <div className="auth-input"><Lock size={18}/><input type="password" name="confirmPassword" value={form.confirmPassword} onChange={handleChange} required minLength={8} maxLength={128}/></div>
          <button
            type="submit"
            className="auth-button"
            disabled={loading}
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>

        </form>

        {message && (
          <p
            className="auth-message"
            role="status"
            style={{
              color: messageType === 'success' ? '#22c55e' : '#ef4444'
            }}
          >
            {message}
          </p>
        )}

        <p className="auth-footer">
          Already have an account?
          <Link to="/login"> Login</Link>
        </p>

      </div>

      <p className="auth-bottom">
        © 2026 AgroNexa. Growing a smarter future.
      </p>

    </div>
  )
}
