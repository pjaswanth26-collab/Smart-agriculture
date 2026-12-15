"""SQLAlchemy ORM models for AgroNexa (SmartAgri)."""

from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class Farmer(Base):
    """Registered farmer or agricultural learner profile."""

    __tablename__ = "farmers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    location = Column(String(150), nullable=False)
    contact = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Farm(Base):
    """Farm plot managed within the system."""

    __tablename__ = "farms"

    id = Column(Integer, primary_key=True, index=True)
    farmer_name = Column(String(120), nullable=False, index=True)
    farm_name = Column(String(150), nullable=False, index=True)
    location = Column(String(150), nullable=False)
    area_acres = Column(Float, nullable=False)
    soil_type = Column(String(80), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    crops = relationship(
        "Crop",
        back_populates="farm",
        cascade="all, delete-orphan",
    )
    activities = relationship(
        "FarmActivity",
        back_populates="farm",
        cascade="all, delete-orphan",
    )


class Crop(Base):
    """Seasonal crop cultivated on a registered farm."""

    __tablename__ = "crops"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(
        Integer,
        ForeignKey("farms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    crop_name = Column(String(100), nullable=False, index=True)
    season = Column(String(30), nullable=False)  # Kharif, Rabi, Zaid
    cultivated_area = Column(Float, nullable=False)
    status = Column(String(50), nullable=False, default="Active")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    farm = relationship("Farm", back_populates="crops")


class FarmActivity(Base):
    """Field log activity tied to a specific farm."""

    __tablename__ = "farm_activities"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(
        Integer,
        ForeignKey("farms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    activity_type = Column(String(80), nullable=False)
    notes = Column(Text, nullable=True)
    activity_date = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    farm = relationship("Farm", back_populates="activities")


class RecommendationHistory(Base):
    """Audit trail of ML and advisory decision-support queries."""

    __tablename__ = "recommendation_history"

    id = Column(Integer, primary_key=True, index=True)
    module_type = Column(String(30), nullable=False, index=True)  # crop, disease, fertilizer, irrigation
    input_summary = Column(Text, nullable=False)
    prediction_output = Column(Text, nullable=False)
    confidence_or_notes = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class User(Base):
    """Registered AgroNexa user account."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
