"""Main FastAPI entrypoint for AgroNexa (SmartAgri)."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import check_db_connection, init_db
from app.ml.crop_predictor import crop_predictor
from app.ml.disease_detector import disease_detector
from app.routers import auth, crops, farms, ml_services, weather
from app.schemas import HealthResponse, MANDATORY_DISCLAIMER

load_dotenv()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database tables on startup."""
    init_db()
    yield


app = FastAPI(
    title="AgroNexa (SmartAgri) API",
    description="Smart Agriculture Management & Decision-Support Platform REST API",
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(farms.router)
app.include_router(crops.router)
app.include_router(ml_services.router)
app.include_router(weather.router)
app.include_router(auth.router)

@app.get("/", tags=["System"])
def read_root() -> dict:
    """Root welcome message and API summary."""
    return {
        "name": "AgroNexa (SmartAgri) API",
        "version": "1.0.0",
        "status": "running",
        "docs_url": "/docs",
        "health_url": "/api/health",
        "modules": [
            "Farm & Crop Management",
            "Crop Recommendation (ML)",
            "Fertilizer & Soil Nutrient Guidance",
            "Plant Leaf Disease Screening (MobileNetV2 / Fallback)",
            "Weather & Irrigation Support",
        ],
        "disclaimer": MANDATORY_DISCLAIMER,
    }


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Check database connectivity and ML model readiness."""
    db_ok = check_db_connection()
    weather_mode = "live (OpenWeatherMap configured)" if os.getenv("WEATHER_API_KEY", "").strip() else "mock fallback"
    return HealthResponse(
        status="healthy" if db_ok else "degraded",
        database_connected=db_ok,
        crop_model_status=crop_predictor.status,
        disease_model_status=disease_detector.status,
        weather_mode=weather_mode,
        timestamp=datetime.now(timezone.utc),
    )
