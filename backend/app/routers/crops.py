"""Crop CRUD endpoints linked to registered farms."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Crop, Farm
from app.routers.auth import require_current_user
from app.schemas import CropCreate, CropResponse

router = APIRouter(prefix="/api/crops", tags=["Crops"])


def _serialize_crop(crop: Crop) -> CropResponse:
    return CropResponse(
        id=crop.id,
        farm_id=crop.farm_id,
        farm_name=crop.farm.farm_name if crop.farm else None,
        crop_name=crop.crop_name,
        season=crop.season,
        cultivated_area=crop.cultivated_area,
        status=crop.status,
        created_at=crop.created_at,
    )


@router.post("", response_model=CropResponse, status_code=status.HTTP_201_CREATED)
def create_crop(payload: CropCreate, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> CropResponse:
    """Create a crop record assigned to an existing farm."""
    farm = db.query(Farm).filter(Farm.id == payload.farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Referenced farm_id {payload.farm_id} does not exist",
        )

    crop = Crop(
        farm_id=payload.farm_id,
        crop_name=payload.crop_name.strip(),
        season=payload.season,
        cultivated_area=payload.cultivated_area,
        status=payload.status.strip(),
    )
    db.add(crop)
    db.commit()
    db.refresh(crop)
    # Ensure relationship is populated
    crop.farm = farm
    return _serialize_crop(crop)


@router.get("", response_model=List[CropResponse])
def list_crops(
    farm_id: Optional[int] = Query(default=None),
    season: Optional[str] = Query(default=None),
    crop_status: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> List[CropResponse]:
    """List crop records with optional farm, season, status, and text filters."""
    query = db.query(Crop).join(Farm, Farm.id == Crop.farm_id).options(joinedload(Crop.farm)).filter(Farm.user_id == current_user.id)

    if farm_id is not None:
        query = query.filter(Crop.farm_id == farm_id)
    if season and season.strip():
        query = query.filter(Crop.season.ilike(season.strip()))
    if crop_status and crop_status.strip():
        query = query.filter(Crop.status.ilike(crop_status.strip()))
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(Crop.crop_name.ilike(term))

    crops = query.order_by(Crop.created_at.desc(), Crop.id.desc()).all()
    return [_serialize_crop(c) for c in crops]


@router.delete("/{crop_id}")
def delete_crop(crop_id: int, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> dict:
    """Delete a crop record by ID."""
    crop = db.query(Crop).join(Farm, Farm.id == Crop.farm_id).filter(Crop.id == crop_id, Farm.user_id == current_user.id).first()
    if not crop:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Crop {crop_id} not found")
    db.delete(crop)
    db.commit()
    return {"message": "Crop deleted successfully", "id": crop_id}
