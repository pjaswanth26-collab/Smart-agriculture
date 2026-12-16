import React, { useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed, Loader2, MapPin } from 'lucide-react'
import { CITY_SUGGESTIONS, detectCurrentCity } from '../utils/location'

export default function CityLocationField({
  value,
  onChange,
  onLocationResolved,
  variant = 'login',
  autoDetect = true,
  required = false,
  label = 'City / Farm Location',
  placeholder = 'Select or type your city (e.g., Pune)',
}) {
  const containerRef = useRef(null)
  const didAutoDetectRef = useRef(false)
  const [open, setOpen] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [statusNote, setStatusNote] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(-1)

  const filteredCities = useMemo(() => {
    const q = (value || '').trim().toLowerCase()
    if (!q) return CITY_SUGGESTIONS.slice(0, 8)
    return CITY_SUGGESTIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q),
    ).slice(0, 8)
  }, [value])

  const runLocationDetection = async (isAuto = false) => {
    setDetecting(true)
    setStatusNote('Accessing current location...')
    try {
      const detected = await detectCurrentCity()
      onChange(detected.city)
      if (onLocationResolved) onLocationResolved(detected)
      setStatusNote(`Current location selected: ${detected.city}`)
      setOpen(false)
    } catch (err) {
      if (isAuto) {
        setStatusNote('Allow location access or choose a city from suggestions.')
      } else {
        setStatusNote(err?.message || 'Unable to access location. Please choose a city.')
      }
    } finally {
      setDetecting(false)
    }
  }

  useEffect(() => {
    if (!autoDetect || didAutoDetectRef.current || (value && value.trim())) return
    didAutoDetectRef.current = true
    runLocationDetection(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDetect])

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const selectCity = (cityObj) => {
    onChange(cityObj.name)
    if (onLocationResolved) {
      onLocationResolved({ city: cityObj.name, lat: cityObj.lat, lon: cityObj.lon, source: 'suggestion' })
    }
    setStatusNote(`Selected ${cityObj.name}, ${cityObj.state}`)
    setOpen(false)
    setHighlightedIndex(-1)
  }

  const handleKeyDown = (e) => {
    if (!open || filteredCities.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % filteredCities.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) => (prev <= 0 ? filteredCities.length - 1 : prev - 1))
    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
      e.preventDefault()
      selectCity(filteredCities[highlightedIndex])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const isLogin = variant === 'login'
  const inputWrapperClass = isLogin ? 'agro-input' : 'auth-input'
  const accentColor = isLogin ? '#d5ff45' : '#4ade80'
  const dropdownBg = isLogin ? '#092a16' : '#0a120d'
  const dropdownBorder = isLogin ? '#376344' : '#263c2d'

  return (
    <div ref={containerRef} style={{ position: 'relative', marginBottom: isLogin ? '18px' : '16px' }}>
      <label>{label}</label>

      <div className={inputWrapperClass} style={{ marginBottom: '6px' }}>
        <MapPin size={isLogin ? 19 : 18} />

        <input
          type="text"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value)
            setOpen(true)
            setHighlightedIndex(-1)
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          required={required}
        />

        <button
          type="button"
          onClick={() => runLocationDetection(false)}
          disabled={detecting}
          title="Detect current location"
          aria-label="Detect current location"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            border: `1px solid ${dropdownBorder}`,
            background: 'rgba(255,255,255,0.04)',
            color: accentColor,
            borderRadius: '7px',
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 600,
            cursor: detecting ? 'wait' : 'pointer',
            flexShrink: 0,
          }}
        >
          {detecting ? <Loader2 size={13} className="animate-spin" /> : <LocateFixed size={13} />}
          <span>{detecting ? 'Locating' : 'Current'}</span>
        </button>
      </div>

      {statusNote && (
        <p style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px', marginBottom: '4px' }}>
          {statusNote}
        </p>
      )}

      {open && filteredCities.length > 0 && (
        <ul
          role="listbox"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% - 2px)',
            zIndex: 50,
            maxHeight: '190px',
            overflowY: 'auto',
            margin: 0,
            padding: '6px',
            listStyle: 'none',
            background: dropdownBg,
            border: `1px solid ${dropdownBorder}`,
            borderRadius: '10px',
            boxShadow: '0 14px 30px rgba(0, 0, 0, 0.45)',
          }}
        >
          {filteredCities.map((cityObj, idx) => {
            const active = idx === highlightedIndex
            return (
              <li
                key={`${cityObj.name}-${cityObj.state}`}
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  e.preventDefault()
                  selectCity(cityObj)
                }}
                onMouseEnter={() => setHighlightedIndex(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: '7px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  color: '#f0fdf4',
                  background: active ? 'rgba(74, 222, 128, 0.16)' : 'transparent',
                }}
              >
                <span style={{ fontWeight: 600 }}>{cityObj.name}</span>
                <span style={{ fontSize: '11px', color: '#9ca3af' }}>{cityObj.state}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
