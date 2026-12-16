"""Farm and farm-activity CRUD endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Crop, Farm, FarmActivity
from app.routers.auth import require_current_user
from app.schemas import (
    FarmActivityCreate,
    FarmActivityResponse,
    FarmCreate,
    FarmResponse,
)

router = APIRouter(prefix="/api/farms", tags=["Farms"])


def _serialize_farm(farm: Farm, crop_count: int) -> FarmResponse:
    return FarmResponse(
        id=farm.id,
        farmer_name=farm.farmer_name,
        farm_name=farm.farm_name,
        location=farm.location,
        area_acres=farm.area_acres,
        soil_type=farm.soil_type,
        created_at=farm.created_at,
        crop_count=crop_count,
    )


@router.post("", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
def create_farm(payload: FarmCreate, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> FarmResponse:
    """Register a new farm record."""
    farm = Farm(
        user_id=current_user.id,
        farmer_name=payload.farmer_name.strip(),
        farm_name=payload.farm_name.strip(),
        location=payload.location.strip(),
        area_acres=payload.area_acres,
        soil_type=payload.soil_type.strip(),
    )
    db.add(farm)
    db.commit()
    db.refresh(farm)
    return _serialize_farm(farm, crop_count=0)


@router.get("", response_model=List[FarmResponse])
def list_farms(
    search: Optional[str] = Query(default=None, description="Filter by farm name, farmer, or location"),
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> List[FarmResponse]:
    """Retrieve all registered farms with active crop counts."""
    query = db.query(Farm).filter(Farm.user_id == current_user.id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Farm.farm_name.ilike(term),
                Farm.farmer_name.ilike(term),
                Farm.location.ilike(term),
                Farm.soil_type.ilike(term),
            )
        )
    farms = query.order_by(Farm.created_at.desc(), Farm.id.desc()).all()

    counts = dict(
        db.query(Crop.farm_id, func.count(Crop.id))
        .join(Farm, Farm.id == Crop.farm_id)
        .filter(Farm.user_id == current_user.id)
        .group_by(Crop.farm_id)
        .all()
    )
    return [_serialize_farm(f, crop_count=counts.get(f.id, 0)) for f in farms]


@router.get("/{farm_id}", response_model=FarmResponse)
def get_farm(farm_id: int, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> FarmResponse:
    """Retrieve a single farm by ID."""
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Farm {farm_id} not found")
    crop_count = db.query(func.count(Crop.id)).filter(Crop.farm_id == farm_id).scalar() or 0
    return _serialize_farm(farm, crop_count=crop_count)


@router.delete("/{farm_id}")
def delete_farm(farm_id: int, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> dict:
    """Delete a farm record and its linked crops/activities."""
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Farm {farm_id} not found")
    db.delete(farm)
    db.commit()
    return {"message": "Farm deleted successfully", "id": farm_id}


@router.post("/{farm_id}/activities", response_model=FarmActivityResponse, status_code=status.HTTP_201_CREATED)
def create_farm_activity(
    farm_id: int,
    payload: FarmActivityCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_current_user),
) -> FarmActivityResponse:
    """Log an agricultural field activity for a farm."""
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Farm {farm_id} not found")
    activity = FarmActivity(
        farm_id=farm_id,
        activity_type=payload.activity_type.strip(),
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity


@router.get("/{farm_id}/activities", response_model=List[FarmActivityResponse])
def list_farm_activities(farm_id: int, db: Session = Depends(get_db), current_user=Depends(require_current_user)) -> List[FarmActivityResponse]:
    """Retrieve logged activities for a specific farm."""
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Farm {farm_id} not found")
    return (
        db.query(FarmActivity)
        .filter(FarmActivity.farm_id == farm_id)
        .order_by(FarmActivity.activity_date.desc())
        .all()
    )
