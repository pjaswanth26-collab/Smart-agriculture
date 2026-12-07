"""Weather integration & irrigation scheduling advisory endpoint."""

from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.advisory_engine import compute_irrigation_advice
from app.models import RecommendationHistory
from app.schemas import DailyForecastItem, MANDATORY_DISCLAIMER, WeatherIrrigationResponse

router = APIRouter(prefix="/api", tags=["Weather & Irrigation"])

MOCK_CITY_BASELINES: Dict[str, Dict[str, Any]] = {
    "pune": {"country": "IN", "temp": 27.5, "humidity": 62, "wind": 14.2, "condition": "Partly Cloudy", "rain_24h": 2.4},
    "ludhiana": {"country": "IN", "temp": 24.0, "humidity": 54, "wind": 11.0, "condition": "Clear Sky", "rain_24h": 0.0},
    "indore": {"country": "IN", "temp": 29.5, "humidity": 48, "wind": 15.5, "condition": "Warm & Breezy", "rain_24h": 0.0},
    "coimbatore": {"country": "IN", "temp": 28.0, "humidity": 74, "wind": 12.8, "condition": "Light Showers", "rain_24h": 14.2},
    "varanasi": {"country": "IN", "temp": 26.2, "humidity": 68, "wind": 9.4, "condition": "Humid Haze", "rain_24h": 4.0},
    "bengaluru": {"country": "IN", "temp": 24.8, "humidity": 71, "wind": 13.0, "condition": "Scattered Clouds", "rain_24h": 6.5},
    "nagpur": {"country": "IN", "temp": 34.2, "humidity": 38, "wind": 10.5, "condition": "Hot & Dry", "rain_24h": 0.0},
    "karnal": {"country": "IN", "temp": 22.8, "humidity": 58, "wind": 8.6, "condition": "Mild Sunshine", "rain_24h": 0.5},
}


def _build_mock_weather(city: Optional[str], lat: Optional[float], lon: Optional[float]) -> Dict[str, Any]:
    """Generate deterministic, realistic weather + 3-day outlook when WEATHER_API_KEY is unset."""
    label = city.strip() if city and city.strip() else f"Coord ({lat:.2f}, {lon:.2f})"
    key = label.lower()

    if key in MOCK_CITY_BASELINES:
        base = MOCK_CITY_BASELINES[key]
        temp = float(base["temp"])
        humidity = float(base["humidity"])
        wind = float(base["wind"])
        condition = str(base["condition"])
        rain_24h = float(base["rain_24h"])
        country = str(base["country"])
    else:
        digest = int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:8], 16)
        temp = round(20.0 + (digest % 160) / 10.0, 1)  # 20.0 - 35.9 C
        humidity = float(40 + (digest // 7) % 48)       # 40 - 87 %
        wind = round(6.0 + (digest // 13) % 140 / 10.0, 1)
        rain_24h = round(((digest // 19) % 18) * 1.1 if humidity > 68 else 0.0, 1)
        condition = (
            "Moderate Rain" if rain_24h >= 12
            else "Light Showers" if rain_24h > 0
            else "Hot & Sunny" if temp >= 32
            else "Partly Cloudy"
        )
        country = "IN"

    today = datetime.now(timezone.utc).date()
    forecast: List[DailyForecastItem] = []
    for offset in range(1, 4):
        day_date = today + timedelta(days=offset)
        day_name = day_date.strftime("%a, %b %d")
        delta_t = [-0.8, 0.5, -0.3][offset - 1]
        rain_factor = [0.8, 1.25, 0.6][offset - 1]
        day_rain = round(max(0.0, rain_24h * rain_factor), 1)
        day_hum = min(95.0, max(25.0, round(humidity + (offset * 2 if day_rain > 0 else -2), 1)))
        day_cond = "Rain Expected" if day_rain >= 10 else "Light Rain" if day_rain >= 2 else condition
        forecast.append(
            DailyForecastItem(
                day=day_name,
                condition=day_cond,
                temp_min_c=round(temp - 4.5 + delta_t, 1),
                temp_max_c=round(temp + 2.5 + delta_t, 1),
                humidity_pct=day_hum,
                rain_mm=day_rain,
            )
        )

    total_3day_rain = sum(item.rain_mm for item in forecast)
    action, advice = compute_irrigation_advice(temp, humidity, rain_24h, total_3day_rain)

    return {
        "location": label.title() if city else label,
        "country": country,
        "source": "mock",
        "temperature_c": temp,
        "feels_like_c": round(temp + (1.2 if humidity > 70 else -0.4), 1),
        "humidity_pct": humidity,
        "wind_kmh": wind,
        "condition": condition,
        "rainfall_mm_24h": rain_24h,
        "forecast_3day": forecast,
        "irrigation_advice": advice,
        "irrigation_action": action,
    }


async def _fetch_openweather(
    api_key: str,
    city: Optional[str],
    lat: Optional[float],
    lon: Optional[float],
) -> Dict[str, Any]:
    """Fetch current weather + 3-day outlook from OpenWeatherMap API."""
    params: Dict[str, Any] = {"appid": api_key, "units": "metric"}
    if city and city.strip():
        params["q"] = city.strip()
    elif lat is not None and lon is not None:
        params["lat"] = lat
        params["lon"] = lon
    else:
        raise ValueError("City or lat/lon must be provided")

    async with httpx.AsyncClient(timeout=8.0) as client:
        current_resp = await client.get("https://api.openweathermap.org/data/2.5/weather", params=params)
        current_resp.raise_for_status()
        cur = current_resp.json()

        forecast_resp = await client.get("https://api.openweathermap.org/data/2.5/forecast", params=params)
        forecast_resp.raise_for_status()
        fc = forecast_resp.json()

    temp = float(cur["main"]["temp"])
    feels_like = float(cur["main"].get("feels_like", temp))
    humidity = float(cur["main"]["humidity"])
    wind_kmh = round(float(cur.get("wind", {}).get("speed", 0.0)) * 3.6, 1)
    condition = str(cur["weather"][0]["description"]).title() if cur.get("weather") else "Clear"
    rain_24h = float(cur.get("rain", {}).get("1h", 0.0) or cur.get("rain", {}).get("3h", 0.0) or 0.0)

    # Aggregate 3-hourly forecast slots into next 3 distinct days
    buckets: Dict[str, List[Dict[str, Any]]] = {}
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for entry in fc.get("list", []):
        dt_txt = entry.get("dt_txt", "")
        day_key = dt_txt.split(" ")[0]
        if not day_key or day_key == today_str:
            continue
        buckets.setdefault(day_key, []).append(entry)

    forecast_items: List[DailyForecastItem] = []
    for day_key in sorted(buckets.keys())[:3]:
        slots = buckets[day_key]
        t_min = min(float(s["main"]["temp_min"]) for s in slots)
        t_max = max(float(s["main"]["temp_max"]) for s in slots)
        avg_hum = sum(float(s["main"]["humidity"]) for s in slots) / len(slots)
        day_rain = sum(float(s.get("rain", {}).get("3h", 0.0)) for s in slots)
        mid_slot = slots[len(slots) // 2]
        day_cond = str(mid_slot["weather"][0]["description"]).title() if mid_slot.get("weather") else "Clear"
        pretty_day = datetime.strptime(day_key, "%Y-%m-%d").strftime("%a, %b %d")

        forecast_items.append(
            DailyForecastItem(
                day=pretty_day,
                condition=day_cond,
                temp_min_c=round(t_min, 1),
                temp_max_c=round(t_max, 1),
                humidity_pct=round(avg_hum, 1),
                rain_mm=round(day_rain, 1),
            )
        )

    total_3day_rain = sum(item.rain_mm for item in forecast_items)
    action, advice = compute_irrigation_advice(temp, humidity, rain_24h, total_3day_rain)

    return {
        "location": cur.get("name") or (city or "Selected Location"),
        "country": cur.get("sys", {}).get("country", ""),
        "source": "live",
        "temperature_c": round(temp, 1),
        "feels_like_c": round(feels_like, 1),
        "humidity_pct": round(humidity, 1),
        "wind_kmh": wind_kmh,
        "condition": condition,
        "rainfall_mm_24h": round(rain_24h, 1),
        "forecast_3day": forecast_items,
        "irrigation_advice": advice,
        "irrigation_action": action,
    }


@router.get("/weather", response_model=WeatherIrrigationResponse)
async def get_weather_and_irrigation(
    city: Optional[str] = Query(default=None, description="City name (e.g., Pune, Ludhiana)"),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lon: Optional[float] = Query(default=None, ge=-180, le=180),
    save_history: bool = Query(default=False, description="Persist irrigation advisory to RecommendationHistory"),
    db: Session = Depends(get_db),
) -> WeatherIrrigationResponse:
    """Fetch live OpenWeatherMap data (or clean mock fallback) with irrigation advice."""
    if not city and (lat is None or lon is None):
        city = "Pune"

    api_key = os.getenv("WEATHER_API_KEY", "").strip()
    data: Optional[Dict[str, Any]] = None

    if api_key:
        try:
            data = await _fetch_openweather(api_key, city, lat, lon)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 404:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Location '{city}' not found by OpenWeatherMap.",
                )
            data = _build_mock_weather(city, lat, lon)
        except Exception:
            data = _build_mock_weather(city, lat, lon)
    else:
        data = _build_mock_weather(city, lat, lon)

    if save_history:
        history = RecommendationHistory(
            module_type="irrigation",
            input_summary=json.dumps({"location": data["location"], "source": data["source"]}),
            prediction_output=f"{data['irrigation_action']}: {data['irrigation_advice']}",
            confidence_or_notes=f"{data['temperature_c']}°C, {data['humidity_pct']}% RH",
        )
        db.add(history)
        db.commit()

    return WeatherIrrigationResponse(**data, disclaimer=MANDATORY_DISCLAIMER)
