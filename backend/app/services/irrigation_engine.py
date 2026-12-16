"""FAO-56 Hargreaves ET0 & Smart Irrigation Scheduling Engine."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Dict, Optional

CROP_KC_STAGES: Dict[str, Dict[str, float]] = {
    "rice": {"initial": 1.05, "development": 1.15, "mid_season": 1.20, "late_season": 0.90},
    "wheat": {"initial": 0.35, "development": 0.75, "mid_season": 1.15, "late_season": 0.40},
    "maize": {"initial": 0.40, "development": 0.80, "mid_season": 1.20, "late_season": 0.60},
    "tomato": {"initial": 0.60, "development": 0.85, "mid_season": 1.15, "late_season": 0.80},
    "cotton": {"initial": 0.35, "development": 0.75, "mid_season": 1.18, "late_season": 0.65},
    "sugarcane": {"initial": 0.40, "development": 0.85, "mid_season": 1.25, "late_season": 0.75},
    "chickpea": {"initial": 0.40, "development": 0.75, "mid_season": 1.00, "late_season": 0.35},
    "default": {"initial": 0.45, "development": 0.80, "mid_season": 1.10, "late_season": 0.65},
}

SOIL_RETENTION_FACTORS: Dict[str, str] = {
    "sandy loam": "Low water-holding capacity; prefers shorter, more frequent irrigations.",
    "red loamy": "Moderate infiltration and retention; avoid over-saturation.",
    "black cotton": "High clay water retention; space out irrigations and ensure drainage to prevent waterlogging.",
    "alluvial": "Balanced moisture retention and drainage.",
    "clay loam": "Slow drainage; monitor topsoil moisture before irrigating.",
    "laterite": "Fast-draining; benefits from mulching and drip irrigation.",
}


def estimate_hargreaves_et0(
    temp_min_c: float,
    temp_max_c: float,
    latitude: float = 18.5,
) -> float:
    """Estimate reference evapotranspiration (ET0, mm/day) using FAO-56 Hargreaves equation."""
    t_mean = (temp_min_c + temp_max_c) / 2.0
    t_range = max(1.0, temp_max_c - temp_min_c)

    # Extraterrestrial radiation Ra approximation (MJ/m2/day)
    doy = datetime.now(timezone.utc).timetuple().tm_yday
    lat_rad = math.radians(latitude)
    dr = 1.0 + 0.033 * math.cos(2.0 * math.pi * doy / 365.0)
    decl = 0.409 * math.sin((2.0 * math.pi * doy / 365.0) - 1.39)
    ws = math.acos(max(-1.0, min(1.0, -math.tan(lat_rad) * math.tan(decl))))
    ra_mj = (24.0 * 60.0 / math.pi) * 0.0820 * dr * (
        ws * math.sin(lat_rad) * math.sin(decl)
        + math.cos(lat_rad) * math.cos(decl) * math.sin(ws)
    )
    ra_mm = ra_mj * 0.408
    et0 = 0.0023 * (t_mean + 17.8) * math.sqrt(t_range) * ra_mm
    return round(max(0.5, et0), 2)


def compute_smart_irrigation_plan(
    crop_name: str,
    growth_stage: str,
    soil_type: str,
    area_acres: float,
    temp_min_c: float,
    temp_max_c: float,
    humidity_pct: float,
    rain_24h_mm: float,
    rain_3day_mm: float,
    latitude: float = 18.5,
    soil_moisture_pct: Optional[float] = None,
) -> Dict[str, Any]:
    """Calculate crop water requirement (ETc) and irrigation schedule."""
    et0 = estimate_hargreaves_et0(temp_min_c, temp_max_c, latitude)
    crop_key = crop_name.strip().lower()
    stage_key = growth_stage.strip().lower().replace(" ", "_")
    kc_map = CROP_KC_STAGES.get(crop_key, CROP_KC_STAGES["default"])
    kc = kc_map.get(stage_key, kc_map["mid_season"])
    etc_mm = round(et0 * kc, 2)

    effective_rain_3day = round(rain_3day_mm * 0.75, 1)
    three_day_crop_need = round(etc_mm * 3.0, 1)
    net_deficit_mm = round(max(0.0, three_day_crop_need - effective_rain_3day), 1)

    if rain_24h_mm >= 12.0 or effective_rain_3day >= three_day_crop_need:
        action = "Delay Irrigation"
        timing = "Hold irrigation for 48-72 hours and re-check soil moisture."
        waterlogging_warning = "Elevated waterlogging risk if irrigated ahead of forecasted rain."
    elif soil_moisture_pct is not None and soil_moisture_pct >= 65.0:
        action = "Monitor Soil Moisture"
        timing = "Soil moisture is adequate; re-check root zone in 24-48 hours."
        waterlogging_warning = "No immediate drought or waterlogging alert."
    elif net_deficit_mm >= 12.0 or (temp_max_c >= 35.0 and humidity_pct <= 45.0):
        action = "Schedule Irrigation"
        timing = "Irrigate early morning (5:30-8:30 AM) or late evening to minimize evaporation."
        waterlogging_warning = "Low waterlogging risk; monitor for heat/drought stress."
    else:
        action = "Light Supplemental Irrigation"
        timing = "Apply light root-zone irrigation only if top 5 cm of soil feels dry."
        waterlogging_warning = "Standard drainage precautions apply."

    soil_note = SOIL_RETENTION_FACTORS.get(
        soil_type.strip().lower(),
        "Check topsoil moisture by hand before operating pumps.",
    )

    return {
        "crop_name": crop_name.title(),
        "growth_stage": growth_stage,
        "soil_type": soil_type,
        "area_acres": area_acres,
        "et0_mm_day": et0,
        "crop_coefficient_kc": kc,
        "etc_mm_day": etc_mm,
        "three_day_crop_need_mm": three_day_crop_need,
        "effective_3day_rain_mm": effective_rain_3day,
        "net_3day_deficit_mm": net_deficit_mm,
        "action": action,
        "suggested_timing": timing,
        "soil_guidance": soil_note,
        "waterlogging_and_drought_notes": waterlogging_warning,
        "methodology_note": (
            "Estimated via FAO-56 Hargreaves ET0 using live temperature & latitude and standard crop Kc. "
            "No physical field soil-moisture sensors are connected unless explicitly configured."
        ),
    }
