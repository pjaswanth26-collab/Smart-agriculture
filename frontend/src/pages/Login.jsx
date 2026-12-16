
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Leaf,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight
} from 'lucide-react'

import { loginUser, getErrorMessage } from '../api/client'
import CityLocationField from '../components/CityLocationField'
import { getSavedUserLocation, saveUserLocation } from '../utils/location'
import './Auth.css'

export default function Login() {
  const navigate = useNavigate()
  const savedLocation = getSavedUserLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [city, setCity] = useState(savedLocation?.city || '')
  const [coords, setCoords] = useState(
    savedLocation?.lat != null && savedLocation?.lon != null
      ? { lat: savedLocation.lat, lon: savedLocation.lon }
      : null,
  )
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()

    setMessage('')
    setLoading(true)

    try {
      await loginUser({
        email: email.trim(),
        password: password
      })

      if (city.trim() || coords) {
        saveUserLocation({
          city: city.trim(),
          lat: coords?.lat ?? null,
          lon: coords?.lon ?? null,
        })
      }

      setMessage('Login successful!')

      navigate('/dashboard')
    } catch (error) {
      setMessage(getErrorMessage(error, 'Login failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="agro-login">

      <header className="agro-header">
        <Link to="/login" className="agro-logo">
          <span className="agro-logo-icon">
            <Leaf size={25} />
          </span>
          <span>AGRO<span>NEXA</span></span>
        </Link>

        <div className="agro-header-text">
          SMART AGRICULTURE PLATFORM
        </div>
      </header>

      <main className="agro-login-content">

        <section className="agro-farm-side">
          <div className="farm-label">
            <span></span>
            GROWING A SUSTAINABLE FUTURE
          </div>

          <h1>
            Grow the Future
            <br />
            with <span>Smart Agriculture.</span>
          </h1>

          <p>
            Empowering farmers with intelligent technology,
            better crop insights and sustainable farming solutions.
          </p>

          <div className="farm-bottom">
            <Leaf size={19} />
            <span>BETTER FARMING. BETTER TOMORROW.</span>
          </div>
        </section>

        <section className="agro-form-side">

          <div className="agro-form-card">

            <div className="form-leaf-icon">
              <Leaf size={26} />
            </div>

            <span className="form-eyebrow">WELCOME BACK</span>

            <h2>Login to your account</h2>

            <p className="form-description">
              Welcome back! Enter your details to continue.
            </p>

            <form onSubmit={handleLogin}>

              <label>Email Address</label>

              <div className="agro-input">
                <Mail size={19} />

                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <label>Password</label>

              <div className="agro-input">
                <Lock size={19} />

                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <button
                  type="button"
                  className="agro-eye"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword
                    ? <EyeOff size={19} />
                    : <Eye size={19} />
                  }
                </button>
              </div>

              <CityLocationField
                value={city}
                onChange={(nextCity) => {
                  setCity(nextCity)
                  setCoords(null)
                }}
                onLocationResolved={(resolved) => {
                  setCoords(
                    resolved?.lat != null && resolved?.lon != null
                      ? { lat: resolved.lat, lon: resolved.lon }
                      : null,
                  )
                }}
                variant="login"
                autoDetect={!savedLocation?.city}
                label="City / Location"
                placeholder="Select city or auto-detect location"
              />

              <button
                type="submit"
                className="agro-submit"
                disabled={loading}
              >
                {loading ? 'Logging in...' : 'Login to AgroNexa'}
                <ArrowRight size={19} />
              </button>

            </form>

            {message && (
              <p className="agro-message" role="status">
                {message}
              </p>
            )}

            <div className="agro-signup"><Link to="/forgot-password">Forgot Password?</Link></div>
            <div className="agro-signup">
              Don't have an account?
              <Link to="/register">Create Account</Link>
            </div>

            <div className="agro-secure">
              <Lock size={13} />
              Secure access to your farming platform
            </div>

          </div>
        </section>

      </main>

      <footer className="agro-footer">
        © 2026 AgroNexa · Growing a smarter future.
      </footer>

    </div>
  )
}
