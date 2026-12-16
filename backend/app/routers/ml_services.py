"""ML decision-support & advisory history endpoints."""

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from PIL import UnidentifiedImageError
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.advisory_engine import evaluate_fertilizer_guidance
from app.ml.crop_predictor import crop_predictor
from app.ml.disease_detector import disease_detector
from app.models import RecommendationHistory
from app.routers.auth import require_current_user
from app.schemas import (
    CropRecommendationRequest,
    CropRecommendationResponse,
    DiseaseDetectionResponse,
    FertilizerGuidanceRequest,
    FertilizerGuidanceResponse,
    MANDATORY_DISCLAIMER,
    RecommendationHistoryResponse,
)

router = APIRouter(prefix="/api", tags=["ML & Advisory Services"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/recommend-crop", response_model=CropRecommendationResponse)
def recommend_crop(
    payload: CropRecommendationRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> CropRecommendationResponse:
    """Recommend suitable crops from soil NPK, pH, and climate parameters."""
    result = crop_predictor.predict(
        N=payload.N,
        P=payload.P,
        K=payload.K,
        temperature=payload.temperature,
        humidity=payload.humidity,
        ph=payload.ph,
        rainfall=payload.rainfall,
    )

    history = RecommendationHistory(
        user_id=current_user.id,
        module_type="crop",
        input_summary=json.dumps(payload.model_dump()),
        prediction_output=result["recommended_crop"],
        confidence_or_notes=f"{result['confidence']}% ({result['model_used']})",
    )
    db.add(history)
    db.commit()

    return CropRecommendationResponse(**result, disclaimer=MANDATORY_DISCLAIMER)


@router.post("/fertilizer-guidance", response_model=FertilizerGuidanceResponse)
def fertilizer_guidance(
    payload: FertilizerGuidanceRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> FertilizerGuidanceResponse:
    """Evaluate soil NPK/pH against crop targets and provide amendment guidance."""
    result = evaluate_fertilizer_guidance(
        N=payload.N,
        P=payload.P,
        K=payload.K,
        ph=payload.ph,
        crop_name=payload.crop_name,
    )

    history = RecommendationHistory(
        user_id=current_user.id,
        module_type="fertilizer",
        input_summary=json.dumps(payload.model_dump()),
        prediction_output=result["summary"],
        confidence_or_notes=f"pH: {result['ph_status']}",
    )
    db.add(history)
    db.commit()

    return FertilizerGuidanceResponse(**result, disclaimer=MANDATORY_DISCLAIMER)


@router.post("/detect-disease", response_model=DiseaseDetectionResponse)
async def detect_disease(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> DiseaseDetectionResponse:
    """Analyze an uploaded plant leaf image for preliminary disease screening."""
    filename = file.filename or "upload.jpg"
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    content_type = (file.content_type or "").lower()

    if not content_type.startswith("image/") and ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload a JPG, PNG, or WEBP leaf image.",
        )

    image_bytes = await file.read(MAX_IMAGE_BYTES + 1)
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image size exceeds 10 MB limit.",
        )

    try:
        result = disease_detector.predict(image_bytes)
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not decode the uploaded file as a valid image.",
        )

    history = RecommendationHistory(
        user_id=current_user.id,
        module_type="disease",
        input_summary=json.dumps({"filename": filename, "size_bytes": len(image_bytes)}),
        prediction_output=result["predicted_class"],
        confidence_or_notes=f"{result['confidence']}% ({result['severity']})",
    )
    db.add(history)
    db.commit()

    return DiseaseDetectionResponse(**result, disclaimer=MANDATORY_DISCLAIMER)


@router.get("/history", response_model=List[RecommendationHistoryResponse])
def get_recommendation_history(
    module_type: Optional[str] = Query(default=None, description="Filter by crop, disease, fertilizer, or irrigation"),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> List[RecommendationHistoryResponse]:
    """Retrieve recent decision-support queries for the dashboard."""
    query = db.query(RecommendationHistory).filter(RecommendationHistory.user_id == current_user.id)
    if module_type and module_type.strip():
        query = query.filter(RecommendationHistory.module_type == module_type.strip().lower())
    return (
        query.order_by(RecommendationHistory.created_at.desc(), RecommendationHistory.id.desc())
        .limit(limit)
        .all()
    )
