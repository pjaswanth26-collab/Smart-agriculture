"""Pydantic request and response validation schemas for AgroNexa."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

MANDATORY_DISCLAIMER = (
    "Preliminary decision-support guidance only — validate with local agronomic "
    "experts and laboratory soil testing before field application."
)

ALLOWED_SEASONS = ("Kharif", "Rabi", "Zaid")


# ---------------------------------------------------------------------------
# Farmer Schemas
# ---------------------------------------------------------------------------
class FarmerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=150)
    contact: Optional[str] = Field(default=None, max_length=100)


class FarmerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    location: str
    contact: Optional[str] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Farm Schemas
# ---------------------------------------------------------------------------
class FarmCreate(BaseModel):
    farmer_name: str = Field(..., min_length=2, max_length=120)
    farm_name: str = Field(..., min_length=2, max_length=150)
    location: str = Field(..., min_length=2, max_length=150)
    area_acres: float = Field(..., gt=0, le=100000)
    soil_type: str = Field(..., min_length=2, max_length=80)


class FarmResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farmer_name: str
    farm_name: str
    location: str
    area_acres: float
    soil_type: str
    created_at: datetime
    crop_count: int = 0


# ---------------------------------------------------------------------------
# Crop Schemas
# ---------------------------------------------------------------------------
class CropCreate(BaseModel):
    farm_id: int = Field(..., ge=1)
    crop_name: str = Field(..., min_length=2, max_length=100)
    season: str = Field(..., description="One of: Kharif, Rabi, Zaid")
    cultivated_area: float = Field(..., gt=0, le=100000)
    status: str = Field(default="Active", min_length=2, max_length=50)

    @field_validator("season")
    @classmethod
    def validate_season(cls, value: str) -> str:
        normalized = value.strip().capitalize()
        if normalized not in ALLOWED_SEASONS:
            raise ValueError(f"season must be one of {ALLOWED_SEASONS}")
        return normalized


class CropResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    farm_name: Optional[str] = None
    crop_name: str
    season: str
    cultivated_area: float
    status: str
    created_at: datetime

class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse



# ---------------------------------------------------------------------------
# Farm Activity Schemas
# ---------------------------------------------------------------------------
class FarmActivityCreate(BaseModel):
    activity_type: str = Field(..., min_length=2, max_length=80)
    notes: Optional[str] = Field(default=None, max_length=2000)


class FarmActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    activity_type: str
    notes: Optional[str] = None
    activity_date: datetime


# ---------------------------------------------------------------------------
# ML & Advisory Schemas
# ---------------------------------------------------------------------------
class CropRecommendationRequest(BaseModel):
    N: float = Field(..., ge=0, le=300, description="Nitrogen content in soil (kg/ha)")
    P: float = Field(..., ge=0, le=300, description="Phosphorus content in soil (kg/ha)")
    K: float = Field(..., ge=0, le=350, description="Potassium content in soil (kg/ha)")
    temperature: float = Field(..., ge=-5, le=55, description="Ambient temperature (°C)")
    humidity: float = Field(..., ge=0, le=100, description="Relative humidity (%)")
    ph: float = Field(..., ge=0, le=14, description="Soil pH")
    rainfall: float = Field(..., ge=0, le=1000, description="Rainfall (mm)")


class AlternativeCrop(BaseModel):
    crop: str
    confidence: float


class CropRecommendationResponse(BaseModel):
    recommended_crop: str
    confidence: float
    alternative_crops: List[AlternativeCrop]
    model_used: str
    agronomic_notes: str
    disclaimer: str = MANDATORY_DISCLAIMER


class FertilizerGuidanceRequest(BaseModel):
    N: float = Field(..., ge=0, le=300)
    P: float = Field(..., ge=0, le=300)
    K: float = Field(..., ge=0, le=350)
    ph: float = Field(..., ge=0, le=14)
    crop_name: str = Field(..., min_length=2, max_length=100)


class NutrientStatus(BaseModel):
    nutrient: Literal["N", "P", "K"]
    label: str
    current_value: float
    optimal_min: float
    optimal_max: float
    status: Literal["Low", "Optimal", "High"]
    fill_percent: float
    guidance: str


class FertilizerGuidanceResponse(BaseModel):
    crop_name: str
    ph_value: float
    ph_status: str
    ph_guidance: str
    nutrient_statuses: List[NutrientStatus]
    inorganic_suggestions: List[str]
    organic_amendments: List[str]
    summary: str
    disclaimer: str = MANDATORY_DISCLAIMER


class DiseaseDetectionResponse(BaseModel):
    predicted_class: str
    confidence: float
    severity: str
    model_used: str
    preventive_care_tips: List[str]
    image_metadata: Dict[str, Any]
    disclaimer: str = MANDATORY_DISCLAIMER


# ---------------------------------------------------------------------------
# Weather & Irrigation Schemas
# ---------------------------------------------------------------------------
class DailyForecastItem(BaseModel):
    day: str
    condition: str
    temp_min_c: float
    temp_max_c: float
    humidity_pct: float
    rain_mm: float


class WeatherIrrigationResponse(BaseModel):
    location: str
    country: str
    source: Literal["live", "mock"]
    temperature_c: float
    feels_like_c: float
    humidity_pct: float
    wind_kmh: float
    condition: str
    rainfall_mm_24h: float
    forecast_3day: List[DailyForecastItem]
    irrigation_advice: str
    irrigation_action: Literal["Delay Irrigation", "Schedule Light Irrigation", "Standard Irrigation", "Monitor Soil Moisture"]
    disclaimer: str = MANDATORY_DISCLAIMER


# ---------------------------------------------------------------------------
# Recommendation History & Health Schemas
# ---------------------------------------------------------------------------
class RecommendationHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    module_type: str
    input_summary: str
    prediction_output: str
    confidence_or_notes: Optional[str] = None
    created_at: datetime


class HealthResponse(BaseModel):
    status: str
    database_connected: bool
    crop_model_status: str
    disease_model_status: str
    weather_mode: str
    timestamp: datetime

    
class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: int
    name: str
    email: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse