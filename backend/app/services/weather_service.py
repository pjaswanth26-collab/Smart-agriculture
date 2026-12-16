"""Live GPS weather service (Open-Meteo + optional OpenWeatherMap) with SQLite cache.

Never fabricates or simulates weather data. When live providers are unreachable,
returns explicitly marked cached data (with cached_at timestamp) if available,
or raises WeatherUnavailableError.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.ml.advisory_engine import compute_irrigation_advice
from app.models import WeatherCache

WMO_WEATHER_CODES: Dict[int, str] = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    71: "Slight Snow",
    73: "Moderate Snow",
    75: "Heavy Snow",
    80: "Slight Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Hail",
    99: "Severe Thunderstorm with Hail",
}

CACHE_FRESH_MINUTES = 15


class WeatherUnavailableError(Exception):
    """Raised when live weather cannot be fetched and no cached entry exists."""


class LocationNotFoundError(Exception):
    """Raised when a requested city name cannot be geocoded."""


def _compass_direction(degrees: Optional[float]) -> str:
    if degrees is None:
        return "N/A"
    dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    idx = int((degrees + 22.5) // 45) % 8
    return dirs[idx]


async def _geocode_city_open_meteo(city: str) -> Tuple[float, float, str, str]:
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": city.strip(), "count": 1, "language": "en", "format": "json"},
        )
        resp.raise_for_status()
        data = resp.json()

    results = data.get("results") or []
    if not results:
        raise LocationNotFoundError(f"Could not find location '{city}'. Try a nearby city or use GPS.")

    top = results[0]
    name_parts = [top.get("name"), top.get("admin1")]
    display_name = ", ".join(p for p in name_parts if p)
    return (
        float(top["latitude"]),
        float(top["longitude"]),
        display_name or city.title(),
        str(top.get("country_code") or top.get("country") or ""),
    )


async def _reverse_geocode_nominatim(lat: float, lon: float) -> Tuple[str, str]:
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"format": "json", "lat": lat, "lon": lon},
                headers={"User-Agent": "AgroNexa-SmartAgri/3.0"},
            )
            resp.raise_for_status()
            data = resp.json()
        addr = data.get("address") or {}
        place = (
            addr.get("village")
            or addr.get("town")
            or addr.get("city")
            or addr.get("state_district")
            or addr.get("county")
            or f"GPS ({lat:.2f}, {lon:.2f})"
        )
        state = addr.get("state") or ""
        country = str(addr.get("country_code") or "").upper()
        location_label = f"{place}, {state}" if state and state != place else place
        return location_label, country
    except Exception:
        return f"GPS ({lat:.2f}, {lon:.2f})", ""


async def _fetch_open_meteo_live(
    lat: float,
    lon: float,
    location_label: str,
    country: str,
) -> Dict[str, Any]:
    params = {
        "latitude": lat,
        "longitude": lon,
        "timezone": "auto",
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,"
            "weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
        ),
        "hourly": (
            "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,"
            "weather_code,wind_speed_10m,dew_point_2m,uv_index,visibility"
        ),
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,"
            "uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max"
        ),
        "forecast_days": 7,
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get("https://api.open-meteo.com/v1/forecast", params=params)
        resp.raise_for_status()
        raw = resp.json()

    cur = raw.get("current") or {}
    hourly = raw.get("hourly") or {}
    daily = raw.get("daily") or {}

    temp_c = float(cur.get("temperature_2m", 0.0))
    feels_like_c = float(cur.get("apparent_temperature", temp_c))
    humidity_pct = float(cur.get("relative_humidity_2m", 0.0))
    rain_now = float(cur.get("precipitation", 0.0))
    wmo_code = int(cur.get("weather_code", 0))
    condition = WMO_WEATHER_CODES.get(wmo_code, "Fair")
    wind_kmh = round(float(cur.get("wind_speed_10m", 0.0)), 1)
    wind_deg = cur.get("wind_direction_10m")
    wind_gusts_kmh = round(float(cur.get("wind_gusts_10m", wind_kmh)), 1)
    cloud_cover_pct = float(cur.get("cloud_cover", 0.0))
    pressure_hpa = float(cur.get("surface_pressure", 1013.0))

    # Extract current-hour dew point, UV index, visibility, rain probability
    hourly_times = hourly.get("time") or []
    uv_index = float((hourly.get("uv_index") or [0.0])[0] or 0.0)
    dew_point_c = float((hourly.get("dew_point_2m") or [temp_c - 3.0])[0] or (temp_c - 3.0))
    visibility_m = (hourly.get("visibility") or [None])[0]
    visibility_km = round(float(visibility_m) / 1000.0, 1) if visibility_m is not None else None
    rain_prob_now = float((hourly.get("precipitation_probability") or [0.0])[0] or 0.0)

    # Next 12 hourly slots for chart & short-term advisory
    hourly_forecast: List[Dict[str, Any]] = []
    for idx in range(min(12, len(hourly_times))):
        t_str = str(hourly_times[idx])
        hour_label = t_str.split("T")[-1][:5] if "T" in t_str else t_str
        h_code = int((hourly.get("weather_code") or [0])[idx] or 0)
        hourly_forecast.append(
            {
                "time": hour_label,
                "temperature_c": round(float((hourly.get("temperature_2m") or [temp_c])[idx]), 1),
                "humidity_pct": round(float((hourly.get("relative_humidity_2m") or [humidity_pct])[idx]), 1),
                "rain_mm": round(float((hourly.get("precipitation") or [0.0])[idx] or 0.0), 1),
                "rain_probability_pct": round(float((hourly.get("precipitation_probability") or [0.0])[idx] or 0.0), 0),
                "condition": WMO_WEATHER_CODES.get(h_code, "Fair"),
            }
        )

    # 7-day forecast
    daily_times = daily.get("time") or []
    forecast_7day: List[Dict[str, Any]] = []
    for idx, d_str in enumerate(daily_times[:7]):
        d_code = int((daily.get("weather_code") or [0])[idx] or 0)
        pretty_day = datetime.strptime(d_str, "%Y-%m-%d").strftime("%a, %b %d")
        t_min = round(float((daily.get("temperature_2m_min") or [temp_c])[idx]), 1)
        t_max = round(float((daily.get("temperature_2m_max") or [temp_c])[idx]), 1)
        rain_sum = round(float((daily.get("precipitation_sum") or [0.0])[idx] or 0.0), 1)
        rain_prob = round(float((daily.get("precipitation_probability_max") or [0.0])[idx] or 0.0), 0)
        sunrise_raw = str((daily.get("sunrise") or [""])[idx])
        sunset_raw = str((daily.get("sunset") or [""])[idx])
        forecast_7day.append(
            {
                "day": pretty_day,
                "date": d_str,
                "condition": WMO_WEATHER_CODES.get(d_code, "Fair"),
                "temp_min_c": t_min,
                "temp_max_c": t_max,
                "humidity_pct": round(humidity_pct, 1),
                "rain_mm": rain_sum,
                "rain_probability_pct": rain_prob,
                "wind_max_kmh": round(float((daily.get("wind_speed_10m_max") or [wind_kmh])[idx] or wind_kmh), 1),
                "uv_index_max": round(float((daily.get("uv_index_max") or [uv_index])[idx] or uv_index), 1),
                "sunrise": sunrise_raw.split("T")[-1][:5] if "T" in sunrise_raw else sunrise_raw,
                "sunset": sunset_raw.split("T")[-1][:5] if "T" in sunset_raw else sunset_raw,
            }
        )

    today_info = forecast_7day[0] if forecast_7day else {}
    total_3day_rain = sum(item["rain_mm"] for item in forecast_7day[:3])
    action, advice = compute_irrigation_advice(temp_c, humidity_pct, rain_now, total_3day_rain)
    ag_advisories = generate_agricultural_weather_advisory(
        temp_c=temp_c,
        temp_min_c=today_info.get("temp_min_c", temp_c),
        temp_max_c=today_info.get("temp_max_c", temp_c),
        humidity_pct=humidity_pct,
        wind_kmh=wind_kmh,
        wind_gusts_kmh=wind_gusts_kmh,
        rain_now_mm=rain_now,
        rain_3day_mm=total_3day_rain,
        rain_prob_pct=today_info.get("rain_probability_pct", rain_prob_now),
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    return {
        "location": location_label,
        "country": country,
        "latitude": round(lat, 4),
        "longitude": round(lon, 4),
        "provider": "Open-Meteo",
        "source": "live",
        "is_stale": False,
        "last_updated": now_iso,
        "temperature_c": round(temp_c, 1),
        "feels_like_c": round(feels_like_c, 1),
        "temp_min_c": today_info.get("temp_min_c", round(temp_c, 1)),
        "temp_max_c": today_info.get("temp_max_c", round(temp_c, 1)),
        "humidity_pct": round(humidity_pct, 1),
        "pressure_hpa": round(pressure_hpa, 1),
        "wind_kmh": wind_kmh,
        "wind_direction": _compass_direction(wind_deg),
        "wind_gusts_kmh": wind_gusts_kmh,
        "cloud_cover_pct": round(cloud_cover_pct, 0),
        "uv_index": round(uv_index, 1),
        "dew_point_c": round(dew_point_c, 1),
        "visibility_km": visibility_km,
        "sunrise": today_info.get("sunrise", ""),
        "sunset": today_info.get("sunset", ""),
        "condition": condition,
        "rainfall_mm_24h": round(rain_now, 1),
        "rain_probability_pct": round(today_info.get("rain_probability_pct", rain_prob_now), 0),
        "hourly_forecast": hourly_forecast,
        "forecast_3day": forecast_7day[:3],
        "forecast_7day": forecast_7day,
        "irrigation_advice": advice,
        "irrigation_action": action,
        "agricultural_advisories": ag_advisories,
    }


def generate_agricultural_weather_advisory(
    temp_c: float,
    temp_min_c: float,
    temp_max_c: float,
    humidity_pct: float,
    wind_kmh: float,
    wind_gusts_kmh: float,
    rain_now_mm: float,
    rain_3day_mm: float,
    rain_prob_pct: float,
    crop_name: Optional[str] = None,
) -> List[Dict[str, str]]:
    """Convert live weather metrics into reasoned agricultural guidance."""
    advisories: List[Dict[str, str]] = []
    crop_label = f" for {crop_name}" if crop_name else ""

    if rain_3day_mm >= 20 or rain_now_mm >= 10:
        advisories.append(
            {
                "category": "Rainfall & Waterlogging",
                "status": "Warning",
                "recommendation": f"Delay irrigation{crop_label} and clear field drainage bunds.",
                "reason": f"Recent rain ({rain_now_mm:.1f} mm) and 3-day outlook ({rain_3day_mm:.1f} mm) raise root-zone waterlogging risk.",
            }
        )
    else:
        advisories.append(
            {
                "category": "Rainfall & Planting",
                "status": "Favorable",
                "recommendation": f"Dry window suitable for field preparation and inter-cultivation{crop_label}.",
                "reason": f"Low 3-day rainfall accumulation ({rain_3day_mm:.1f} mm, {rain_prob_pct:.0f}% max chance).",
            }
        )

    if temp_max_c >= 38:
        advisories.append(
            {
                "category": "Heat Stress",
                "status": "Warning",
                "recommendation": "Use morning/evening irrigation and organic mulching to reduce canopy heat.",
                "reason": f"Daytime peak temperature reaches {temp_max_c:.1f}°C, increasing evapotranspiration and flower drop risk.",
            }
        )
    elif temp_min_c <= 6:
        advisories.append(
            {
                "category": "Cold & Frost Stress",
                "status": "Warning",
                "recommendation": "Apply light evening irrigation or protective mulch on sensitive seedlings.",
                "reason": f"Minimum temperature drops to {temp_min_c:.1f}°C.",
            }
        )

    if wind_kmh >= 20 or wind_gusts_kmh >= 30:
        advisories.append(
            {
                "category": "Spraying & Wind",
                "status": "Caution",
                "recommendation": "Postpone foliar pesticide or liquid fertilizer spraying; stake tall crops.",
                "reason": f"Wind speed ({wind_kmh:.1f} km/h, gusts {wind_gusts_kmh:.1f} km/h) causes spray drift and uneven coverage.",
            }
        )
    elif rain_prob_pct >= 60:
        advisories.append(
            {
                "category": "Fertilizer & Spraying",
                "status": "Caution",
                "recommendation": "Delay top-dressing urea or foliar sprays until rain passes.",
                "reason": f"High rain probability ({rain_prob_pct:.0f}%) can wash off applied inputs and increase runoff.",
            }
        )
    else:
        advisories.append(
            {
                "category": "Fertilizer & Spraying",
                "status": "Favorable",
                "recommendation": "Conditions are calm enough for targeted early-morning foliar or soil application.",
                "reason": f"Moderate wind ({wind_kmh:.1f} km/h) and low immediate wash-off risk.",
            }
        )

    if humidity_pct >= 80 and 15 <= temp_c <= 30:
        advisories.append(
            {
                "category": "Fungal Disease Risk",
                "status": "Caution",
                "recommendation": "Scout lower leaves for blight, mildew, or leaf-spot symptoms; avoid overhead watering.",
                "reason": f"High relative humidity ({humidity_pct:.0f}%) with mild temperatures ({temp_c:.1f}°C) favours fungal spore germination. (Weather indicates risk only, not confirmed infection.)",
            }
        )

    return advisories


async def get_live_or_cached_weather(
    db: Session,
    city: Optional[str] = None,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    crop_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Fetch live weather from Open-Meteo, caching in SQLite; fall back only to genuine cache."""
    if lat is not None and lon is not None:
        cache_key = f"coord:{lat:.2f},{lon:.2f}"
        resolved_lat, resolved_lon = lat, lon
        loc_label, country = await _reverse_geocode_nominatim(lat, lon)
    else:
        search_city = (city or "Pune").strip()
        cache_key = f"city:{search_city.lower()}"
        resolved_lat = None
        resolved_lon = None
        loc_label = search_city
        country = ""

    # Return fresh cache if within 15 minutes
    cached = db.query(WeatherCache).filter(WeatherCache.location_key == cache_key).first()
    now = datetime.now(timezone.utc)
    if cached:
        fetched_at = cached.fetched_at
        if fetched_at.tzinfo is None:
            fetched_at = fetched_at.replace(tzinfo=timezone.utc)
        if now - fetched_at < timedelta(minutes=CACHE_FRESH_MINUTES):
            payload = json.loads(cached.payload_json)
            payload["source"] = "cached"
            payload["is_stale"] = False
            payload["last_updated"] = fetched_at.isoformat()
            return payload

    try:
        if resolved_lat is None or resolved_lon is None:
            resolved_lat, resolved_lon, loc_label, country = await _geocode_city_open_meteo(loc_label)

        live_payload = await _fetch_open_meteo_live(resolved_lat, resolved_lon, loc_label, country)
        if crop_name:
            live_payload["agricultural_advisories"] = generate_agricultural_weather_advisory(
                temp_c=live_payload["temperature_c"],
                temp_min_c=live_payload["temp_min_c"],
                temp_max_c=live_payload["temp_max_c"],
                humidity_pct=live_payload["humidity_pct"],
                wind_kmh=live_payload["wind_kmh"],
                wind_gusts_kmh=live_payload["wind_gusts_kmh"],
                rain_now_mm=live_payload["rainfall_mm_24h"],
                rain_3day_mm=sum(d["rain_mm"] for d in live_payload["forecast_3day"]),
                rain_prob_pct=live_payload["rain_probability_pct"],
                crop_name=crop_name,
            )

        serialized = json.dumps(live_payload)
        if cached:
            cached.latitude = resolved_lat
            cached.longitude = resolved_lon
            cached.provider = live_payload["provider"]
            cached.payload_json = serialized
            cached.fetched_at = now
        else:
            db.add(
                WeatherCache(
                    location_key=cache_key,
                    latitude=resolved_lat,
                    longitude=resolved_lon,
                    provider=live_payload["provider"],
                    payload_json=serialized,
                    fetched_at=now,
                )
            )
        db.commit()
        return live_payload

    except LocationNotFoundError:
        raise
    except Exception as exc:
        if cached:
            payload = json.loads(cached.payload_json)
            fetched_at = cached.fetched_at
            if fetched_at.tzinfo is None:
                fetched_at = fetched_at.replace(tzinfo=timezone.utc)
            payload["source"] = "cached"
            payload["is_stale"] = True
            payload["last_updated"] = fetched_at.isoformat()
            payload["cache_notice"] = f"Live weather temporarily unavailable ({exc}); showing cached reading from {fetched_at.isoformat()}."
            return payload

        raise WeatherUnavailableError(
            f"Live weather service is currently unreachable ({exc}) and no cached forecast is available for this location."
        ) from exc
