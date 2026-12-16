"""Main FastAPI entrypoint for AgroNexa (SmartAgri)."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from app.database import check_db_connection, init_db
from app.ml.crop_predictor import crop_predictor
from app.ml.disease_detector import disease_detector
from app.routers import agronomy_extra, ai_assistant, auth, crops, farms, ml_services, plant_doctor, weather
from app.schemas import HealthResponse, MANDATORY_DISCLAIMER

load_dotenv()

PRODUCTION = os.getenv("APP_ENV", "development").strip().lower() == "production"

def validate_production_configuration() -> None:
    if not PRODUCTION:
        return
    secret = os.getenv("SECRET_KEY", "")
    if len(secret) < 32 or secret.lower() in {"change-me", "changeme"}:
        raise RuntimeError("Production requires a strong SECRET_KEY (32+ characters)")
    origins = [v.strip() for v in os.getenv("CORS_ORIGINS", "").split(",") if v.strip()]
    if not origins or any(not v.startswith("https://") or "*" in v for v in origins):
        raise RuntimeError("Production requires explicit HTTPS CORS_ORIGINS")
    hosts = [v.strip() for v in os.getenv("ALLOWED_HOSTS", "").split(",") if v.strip()]
    if not hosts or "*" in hosts:
        raise RuntimeError("Production requires explicit ALLOWED_HOSTS")


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database tables on startup."""
    validate_production_configuration()
    init_db()
    yield


app = FastAPI(
    title="AgroNexa 3.0 API",
    description="Next-Generation Multimodal AI Agricultural Intelligence Platform REST API",
    version="3.0.0",
    lifespan=lifespan,
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None if PRODUCTION else "/redoc",
    openapi_url=None if PRODUCTION else "/openapi.json",
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

if PRODUCTION:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[h.strip() for h in os.getenv("ALLOWED_HOSTS", "").split(",") if h.strip()])

@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    if PRODUCTION:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Cache-Control"] = "no-store"
    return response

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
app.include_router(ai_assistant.router)
app.include_router(plant_doctor.router)
app.include_router(agronomy_extra.router)

@app.get("/", tags=["System"])
def read_root() -> dict:
    """Root welcome message and API summary."""
    return {
        "name": "AgroNexa 3.0 API",
        "version": "3.0.0",
        "status": "running",
        "docs_url": None if PRODUCTION else "/docs",
        "health_url": "/api/health",
        "modules": [
            "Farm & Crop Management",
            "AgroNexa AI Voice & Chat Assistant",
            "Multimodal AI Plant Doctor",
            "Live Weather & Smart Irrigation",
            "Crop Recommendation & Soil Intelligence",
            "AGMARKNET Market Prices & Government Schemes",
            "Reports, Notifications & Settings",
        ],
        "disclaimer": MANDATORY_DISCLAIMER,
    }


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Check database connectivity and ML model readiness."""
    db_ok = check_db_connection()
    weather_mode = "Open-Meteo live with timestamped cache fallback (no simulated data)"
    return HealthResponse(
        status="healthy" if db_ok else "degraded",
        database_connected=db_ok,
        crop_model_status=crop_predictor.status,
        disease_model_status=disease_detector.status,
        weather_mode=weather_mode,
        timestamp=datetime.now(timezone.utc),
    )
