"""Smart Irrigation, Soil Intelligence, Market, Schemes, Notifications, Farm Finance & System APIs."""

from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.advisory_engine import evaluate_fertilizer_guidance
from app.models import (
    Crop,
    Farm,
    FarmTransaction,
    IrrigationRecord,
    Notification,
    RecommendationHistory,
    SoilReport,
)
from app.models import User
from app.routers.auth import require_current_user
from app.schemas import MANDATORY_DISCLAIMER
from app.services.hardware import detect_hardware_profile
from app.services.irrigation_engine import compute_smart_irrigation_plan
from app.services.market_schemes import fetch_agmarknet_prices, list_verified_schemes
from app.services.rag_engine import rag_engine
from app.services.weather_service import WeatherUnavailableError, get_live_or_cached_weather

router = APIRouter(prefix="/api", tags=["AgroNexa 3.0 Platform"])


# ---------------------------------------------------------------------------
# Smart Irrigation (FAO-56 ET0)
# ---------------------------------------------------------------------------
class SmartIrrigationRequest(BaseModel):
    city: Optional[str] = Field(default="Pune")
    lat: Optional[float] = None
    lon: Optional[float] = None
    crop_name: str = Field(default="Rice", min_length=2, max_length=100)
    growth_stage: str = Field(default="mid_season")
    soil_type: str = Field(default="Black Cotton")
    area_acres: float = Field(default=2.0, gt=0)
    soil_moisture_pct: Optional[float] = Field(default=None, ge=0, le=100)
    farm_id: Optional[int] = None


@router.post("/irrigation/advise")
async def smart_irrigation_advise(
    payload: SmartIrrigationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> dict:
    """Compute FAO-56 ET0 irrigation plan using live weather."""
    if payload.farm_id is not None and not db.query(Farm.id).filter(Farm.id == payload.farm_id, Farm.user_id == current_user.id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")
    try:
        weather = await get_live_or_cached_weather(
            db=db, city=payload.city, lat=payload.lat, lon=payload.lon, crop_name=payload.crop_name
        )
    except WeatherUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    rain_3day = sum(float(d.get("rain_mm", 0.0)) for d in weather.get("forecast_3day", []))
    plan = compute_smart_irrigation_plan(
        crop_name=payload.crop_name,
        growth_stage=payload.growth_stage,
        soil_type=payload.soil_type,
        area_acres=payload.area_acres,
        temp_min_c=float(weather.get("temp_min_c", weather["temperature_c"] - 3)),
        temp_max_c=float(weather.get("temp_max_c", weather["temperature_c"] + 3)),
        humidity_pct=float(weather["humidity_pct"]),
        rain_24h_mm=float(weather["rainfall_mm_24h"]),
        rain_3day_mm=rain_3day,
        latitude=float(weather.get("latitude", 18.5)),
        soil_moisture_pct=payload.soil_moisture_pct,
    )

    rec = IrrigationRecord(
        user_id=current_user.id,
        farm_id=payload.farm_id,
        crop_name=plan["crop_name"],
        growth_stage=plan["growth_stage"],
        soil_type=plan["soil_type"],
        et0_mm=plan["et0_mm_day"],
        action=plan["action"],
        notes=plan["suggested_timing"],
    )
    db.add(rec)
    db.commit()

    plan["weather_location"] = weather["location"]
    plan["weather_source"] = weather["source"]
    plan["disclaimer"] = MANDATORY_DISCLAIMER
    return plan


@router.get("/irrigation/history")
def list_irrigation_history(limit: int = Query(default=15, ge=1, le=50), db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> List[dict]:
    rows = db.query(IrrigationRecord).filter(IrrigationRecord.user_id == current_user.id).order_by(IrrigationRecord.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "crop_name": r.crop_name,
            "growth_stage": r.growth_stage,
            "soil_type": r.soil_type,
            "et0_mm": r.et0_mm,
            "action": r.action,
            "notes": r.notes,
            "created_at": r.created_at,
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Advanced Soil Intelligence & History
# ---------------------------------------------------------------------------
class SoilReportCreate(BaseModel):
    N: float = Field(..., ge=0, le=300)
    P: float = Field(..., ge=0, le=300)
    K: float = Field(..., ge=0, le=350)
    ph: float = Field(..., ge=0, le=14)
    crop_name: str = Field(..., min_length=2, max_length=100)
    moisture: Optional[float] = Field(default=None, ge=0, le=100)
    organic_matter: Optional[float] = Field(default=None, ge=0, le=20)
    ec: Optional[float] = Field(default=None, ge=0, le=20)
    farm_id: Optional[int] = None


@router.post("/soil-reports", status_code=status.HTTP_201_CREATED)
def create_soil_report(payload: SoilReportCreate, db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> dict:
    """Analyze lab soil parameters (NPK, pH, moisture, organic matter, EC) and save history."""
    if payload.farm_id is not None and not db.query(Farm.id).filter(Farm.id == payload.farm_id, Farm.user_id == current_user.id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")
    result = evaluate_fertilizer_guidance(
        N=payload.N, P=payload.P, K=payload.K, ph=payload.ph, crop_name=payload.crop_name
    )

    extra_notes: List[str] = []
    if payload.ec is not None:
        if payload.ec > 4.0:
            extra_notes.append(f"High Electrical Conductivity ({payload.ec} dS/m) indicates salinity stress; consider leaching with quality water and gypsum.")
        else:
            extra_notes.append(f"Electrical Conductivity ({payload.ec} dS/m) is within normal non-saline range (<4.0 dS/m).")
    if payload.organic_matter is not None:
        if payload.organic_matter < 0.5:
            extra_notes.append(f"Low soil organic matter ({payload.organic_matter}%); prioritize compost, FYM, and green manuring.")
        else:
            extra_notes.append(f"Organic matter ({payload.organic_matter}%) supports healthy microbial activity.")
    if payload.moisture is not None:
        extra_notes.append(f"Measured soil moisture: {payload.moisture}%.")

    result["extra_soil_metrics"] = extra_notes
    result["disclaimer"] = MANDATORY_DISCLAIMER

    row = SoilReport(
        user_id=current_user.id,
        farm_id=payload.farm_id,
        crop_name=result["crop_name"],
        nitrogen=payload.N,
        phosphorus=payload.P,
        potassium=payload.K,
        ph=payload.ph,
        moisture=payload.moisture,
        organic_matter=payload.organic_matter,
        ec=payload.ec,
        summary=result["summary"],
        report_json=json.dumps(result),
    )
    db.add(row)
    db.add(
        RecommendationHistory(
            user_id=current_user.id,
            module_type="fertilizer",
            input_summary=json.dumps(payload.model_dump()),
            prediction_output=result["summary"],
            confidence_or_notes=f"pH: {result['ph_status']}",
        )
    )
    db.commit()
    db.refresh(row)
    result["id"] = row.id
    result["created_at"] = row.created_at
    return result


@router.get("/soil-reports")
def list_soil_reports(limit: int = Query(default=15, ge=1, le=50), db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> List[dict]:
    rows = db.query(SoilReport).filter(SoilReport.user_id == current_user.id).order_by(SoilReport.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "crop_name": r.crop_name,
            "N": r.nitrogen,
            "P": r.phosphorus,
            "K": r.potassium,
            "ph": r.ph,
            "moisture": r.moisture,
            "organic_matter": r.organic_matter,
            "ec": r.ec,
            "summary": r.summary,
            "created_at": r.created_at,
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Market Intelligence & Government Schemes & RAG Knowledge
# ---------------------------------------------------------------------------
@router.get("/market/prices")
async def get_market_prices(
    commodity: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
) -> dict:
    return await fetch_agmarknet_prices(commodity=commodity, state=state, limit=limit)


@router.get("/schemes")
def get_government_schemes(
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> dict:
    schemes = list_verified_schemes(category=category, search=search)
    return {
        "schemes": schemes,
        "source_status": "curated_reference",
        "reviewed_through": max((s["last_verified"] for s in schemes), default=None),
        "source_note": "Scheme details are a locally maintained reference list, not a live government eligibility check.",
        "eligibility_notice": (
            "These listings indicate potentially eligible schemes based on general criteria. "
            "Confirm final eligibility and deadlines on the official government portal before applying."
        ),
    }


@router.get("/knowledge/search")
def search_agricultural_knowledge(
    q: str = Query(..., min_length=2, max_length=300),
    top_k: int = Query(default=3, ge=1, le=6),
) -> dict:
    return {"query": q, **rag_engine.metadata, "results": rag_engine.retrieve(q, top_k=top_k)}


# ---------------------------------------------------------------------------
# Notifications & Reminders
# ---------------------------------------------------------------------------
class NotificationCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    message: str = Field(..., min_length=2, max_length=1000)
    category: str = Field(default="reminder")
    severity: str = Field(default="info")


@router.get("/notifications")
def list_notifications(db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> List[dict]:
    rows = db.query(Notification).filter(Notification.user_id == current_user.id).order_by(Notification.created_at.desc()).limit(50).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "category": n.category,
            "severity": n.severity,
            "is_read": n.is_read,
            "created_at": n.created_at,
        }
        for n in rows
    ]


@router.post("/notifications", status_code=status.HTTP_201_CREATED)
def create_notification(payload: NotificationCreate, db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> dict:
    row = Notification(
        user_id=current_user.id,
        title=payload.title.strip(),
        message=payload.message.strip(),
        category=payload.category,
        severity=payload.severity,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "title": row.title,
        "message": row.message,
        "category": row.category,
        "severity": row.severity,
        "is_read": row.is_read,
        "created_at": row.created_at,
    }


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> dict:
    row = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    row.is_read = True
    db.commit()
    return {"id": row.id, "is_read": True}


# ---------------------------------------------------------------------------
# Farm Financial Ledger & Data Export
# ---------------------------------------------------------------------------
class FarmTransactionCreate(BaseModel):
    tx_type: str = Field(..., pattern="^(expense|income)$")
    category: str = Field(..., min_length=2, max_length=80)
    amount: float = Field(..., gt=0)
    description: Optional[str] = None


@router.post("/farms/{farm_id}/transactions", status_code=status.HTTP_201_CREATED)
def add_farm_transaction(farm_id: int, payload: FarmTransactionCreate, db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> dict:
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")
    tx = FarmTransaction(
        farm_id=farm_id,
        tx_type=payload.tx_type,
        category=payload.category.strip(),
        amount=payload.amount,
        description=payload.description,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return {
        "id": tx.id,
        "farm_id": tx.farm_id,
        "tx_type": tx.tx_type,
        "category": tx.category,
        "amount": tx.amount,
        "description": tx.description,
        "tx_date": tx.tx_date,
    }


@router.get("/farms/{farm_id}/transactions")
def list_farm_transactions(farm_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> List[dict]:
    if not db.query(Farm.id).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")
    rows = (
        db.query(FarmTransaction)
        .filter(FarmTransaction.farm_id == farm_id)
        .order_by(FarmTransaction.tx_date.desc())
        .all()
    )
    return [
        {
            "id": tx.id,
            "farm_id": tx.farm_id,
            "tx_type": tx.tx_type,
            "category": tx.category,
            "amount": tx.amount,
            "description": tx.description,
            "tx_date": tx.tx_date,
        }
        for tx in rows
    ]


@router.get("/system/export")
def export_user_data(db: Session = Depends(get_db), current_user: User = Depends(require_current_user)) -> dict:
    """Export farms, crops, and advisory history as structured JSON backup."""
    farms = db.query(Farm).filter(Farm.user_id == current_user.id).all()
    crops = db.query(Crop).join(Farm, Farm.id == Crop.farm_id).filter(Farm.user_id == current_user.id).all()
    history = db.query(RecommendationHistory).filter(RecommendationHistory.user_id == current_user.id).order_by(RecommendationHistory.created_at.desc()).limit(100).all()
    return {
        "farms": [
            {
                "id": f.id,
                "farmer_name": f.farmer_name,
                "farm_name": f.farm_name,
                "location": f.location,
                "area_acres": f.area_acres,
                "soil_type": f.soil_type,
            }
            for f in farms
        ],
        "crops": [
            {
                "id": c.id,
                "farm_id": c.farm_id,
                "crop_name": c.crop_name,
                "season": c.season,
                "cultivated_area": c.cultivated_area,
                "status": c.status,
            }
            for c in crops
        ],
        "history_count": len(history),
    }


@router.get("/system/hardware")
def get_system_hardware() -> dict:
    """Return detected OS, CPU, RAM, and ML acceleration capabilities."""
    return detect_hardware_profile()
