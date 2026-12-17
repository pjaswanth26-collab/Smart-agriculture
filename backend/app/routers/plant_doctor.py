"""Advanced Multimodal AI Plant Doctor endpoints (A-Z reports & recovery tracking)."""

from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Farm, PlantFollowUp, PlantReport, RecommendationHistory
from app.routers.auth import require_current_user
from app.schemas import MANDATORY_DISCLAIMER
from app.services.plant_doctor import IMAGE_MIME_TYPES, analyze_plant_submission
from app.services.plant_vision import VisionUnavailable

router = APIRouter(prefix="/api/plant-doctor", tags=["AI Plant Doctor"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024


class FollowUpCreate(BaseModel):
    treatment_applied: Optional[str] = Field(default=None, max_length=200)
    observed_change: str = Field(..., min_length=3, max_length=1500)


@router.post("/analyze")
async def analyze_plant(
    files: List[UploadFile] = File(...),
    plant_part: str = Form(default="leaf", max_length=60),
    crop_hint: str = Form(default="", max_length=80),
    symptoms_text: str = Form(default="", max_length=1000),
    environment_notes: str = Form(default="", max_length=1000),
    ai_execution_mode: str = Form(default="hybrid"),
    language: str = Form(default="en-IN", max_length=12),
    farm_id: Optional[int] = Form(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> dict:
    """Validate plant photos (reject non-plant/blurry/corrupt) and generate A-Z report."""
    if not 1 <= len(files) <= 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload between one and five photos.")
    if farm_id is not None and not db.query(Farm.id).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm not found")

    files_bytes = []
    for index, f in enumerate(files):
        mime = (f.content_type or "").strip().lower()
        if mime not in IMAGE_MIME_TYPES.values():
            raise HTTPException(415, f"Photo {index + 1}: select a JPEG, PNG, or WebP image.")
        raw = await f.read(MAX_IMAGE_BYTES + 1)
        if len(raw) > MAX_IMAGE_BYTES:
            raise HTTPException(413, f"Photo {index + 1} exceeds the 10 MB limit.")
        files_bytes.append((f.filename or "upload.jpg", raw, mime))

    try:
        result = await analyze_plant_submission(
            files_bytes=files_bytes,
            plant_part=plant_part,
            crop_hint=crop_hint,
            symptoms_text=symptoms_text,
            environment_notes=environment_notes,
            ai_execution_mode=ai_execution_mode,
            language=language,
        )
    except VisionUnavailable as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))

    if not result.get("accepted"):
        code = 415 if result.get("reason") == "mime_mismatch" else 400
        raise HTTPException(status_code=code, detail=result.get("message"))

    ident = result["sections"]["A_identification"]
    health = result["sections"]["B_health_assessment"]

    report_row = PlantReport(
        user_id=current_user.id,
        farm_id=farm_id,
        plant_name=ident["common_name"],
        scientific_name=ident["scientific_name"],
        plant_part=plant_part,
        health_status=health["status"],
        status_color=health["status_color"],
        disease_name=health["possible_disease"],
        severity=health["estimated_severity"],
        confidence=ident["confidence"] or 0.0,
        image_hash=result["image_hash"],
        report_json=json.dumps(result),
    )
    db.add(report_row)
    db.add(
        RecommendationHistory(
            user_id=current_user.id,
            module_type="disease",
            input_summary=json.dumps({"plant_part": plant_part, "crop": crop_hint, "images": len(files_bytes)}),
            prediction_output=f"{health['possible_disease']} ({health['status']})",
            confidence_or_notes=f"Identification: {ident['certainty']} ({result['model_used']})",
        )
    )
    db.commit()
    db.refresh(report_row)

    result["report_id"] = report_row.id
    result["created_at"] = report_row.created_at
    result["disclaimer"] = MANDATORY_DISCLAIMER
    return result


@router.get("/reports")
def list_plant_reports(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> List[dict]:
    """Retrieve stored Plant Doctor reports and follow-ups."""
    rows = db.query(PlantReport).filter(PlantReport.user_id == current_user.id).order_by(PlantReport.created_at.desc(), PlantReport.id.desc()).limit(limit).all()
    items = []
    for r in rows:
        followups = [
            {
                "id": fu.id,
                "treatment_applied": fu.treatment_applied,
                "observed_change": fu.observed_change,
                "created_at": fu.created_at,
            }
            for fu in r.followups
        ]
        items.append(
            {
                "id": r.id,
                "plant_name": r.plant_name,
                "scientific_name": r.scientific_name,
                "plant_part": r.plant_part,
                "health_status": r.health_status,
                "status_color": r.status_color,
                "disease_name": r.disease_name,
                "severity": r.severity,
                "confidence": r.confidence,
                "created_at": r.created_at,
                "followups": followups,
                "report": json.loads(r.report_json),
            }
        )
    return items


@router.post("/reports/{report_id}/followup", status_code=status.HTTP_201_CREATED)
def add_plant_followup(
    report_id: int,
    payload: FollowUpCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> dict:
    """Log recovery monitoring observation or treatment activity for an existing report."""
    report = db.query(PlantReport).filter(PlantReport.id == report_id, PlantReport.user_id == current_user.id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Plant report {report_id} not found")

    followup = PlantFollowUp(
        report_id=report_id,
        treatment_applied=payload.treatment_applied,
        observed_change=payload.observed_change,
    )
    db.add(followup)
    db.commit()
    db.refresh(followup)
    return {
        "id": followup.id,
        "report_id": report_id,
        "treatment_applied": followup.treatment_applied,
        "observed_change": followup.observed_change,
        "created_at": followup.created_at,
    }
