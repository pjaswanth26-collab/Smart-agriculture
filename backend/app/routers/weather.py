"""Live weather & agricultural weather advisory endpoints (no simulated data)."""

from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RecommendationHistory
from app.routers.auth import get_optional_current_user
from app.schemas import MANDATORY_DISCLAIMER, WeatherIrrigationResponse
from app.services.weather_service import (
    LocationNotFoundError,
    WeatherUnavailableError,
    get_live_or_cached_weather,
)

router = APIRouter(prefix="/api", tags=["Weather & Irrigation"])


@router.get("/weather", response_model=WeatherIrrigationResponse)
async def get_weather_and_irrigation(
    city: Optional[str] = Query(default=None, description="City name (e.g., Pune, Ludhiana)"),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lon: Optional[float] = Query(default=None, ge=-180, le=180),
    crop_name: Optional[str] = Query(default=None, description="Optional crop for tailored weather advisory"),
    save_history: bool = Query(default=False, description="Persist irrigation advisory to RecommendationHistory"),
    db: Session = Depends(get_db),
    current_user=Depends(get_optional_current_user),
) -> dict:
    """Fetch live weather via Open-Meteo (or explicit cached data on outage); never simulates weather."""
    try:
        data = await get_live_or_cached_weather(
            db=db,
            city=city,
            lat=lat,
            lon=lon,
            crop_name=crop_name,
        )
    except LocationNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except WeatherUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    if save_history:
        if current_user is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to save weather history")
        history = RecommendationHistory(
            user_id=current_user.id,
            module_type="irrigation",
            input_summary=json.dumps({"location": data["location"], "source": data["source"]}),
            prediction_output=f"{data['irrigation_action']}: {data['irrigation_advice']}",
            confidence_or_notes=f"{data['temperature_c']}°C, {data['humidity_pct']}% RH ({data['provider']})",
        )
        db.add(history)
        db.commit()

    data["disclaimer"] = MANDATORY_DISCLAIMER
    return data
