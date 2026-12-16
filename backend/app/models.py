"""SQLAlchemy ORM models for AgroNexa 3.0."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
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


class User(Base):
    """Registered AgroNexa user account."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="farmer")
    location = Column(String(150), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Farm(Base):
    """Farm plot managed within the system."""

    __tablename__ = "farms"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    farmer_name = Column(String(120), nullable=False, index=True)
    farm_name = Column(String(150), nullable=False, index=True)
    location = Column(String(150), nullable=False)
    area_acres = Column(Float, nullable=False)
    soil_type = Column(String(80), nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    crops = relationship("Crop", back_populates="farm", cascade="all, delete-orphan")
    activities = relationship("FarmActivity", back_populates="farm", cascade="all, delete-orphan")
    transactions = relationship("FarmTransaction", back_populates="farm", cascade="all, delete-orphan")


class Crop(Base):
    """Seasonal crop cultivated on a registered farm."""

    __tablename__ = "crops"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    crop_name = Column(String(100), nullable=False, index=True)
    season = Column(String(30), nullable=False)  # Kharif, Rabi, Zaid
    cultivated_area = Column(Float, nullable=False)
    status = Column(String(50), nullable=False, default="Active")
    planting_date = Column(String(30), nullable=True)
    growth_stage = Column(String(60), nullable=True)
    harvest_yield_kg = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    farm = relationship("Farm", back_populates="crops")


class FarmActivity(Base):
    """Field log activity tied to a specific farm."""

    __tablename__ = "farm_activities"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    activity_type = Column(String(80), nullable=False)
    notes = Column(Text, nullable=True)
    activity_date = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    farm = relationship("Farm", back_populates="activities")


class FarmTransaction(Base):
    """Farm expense and income ledger entry."""

    __tablename__ = "farm_transactions"

    id = Column(Integer, primary_key=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    tx_type = Column(String(20), nullable=False)  # expense | income
    category = Column(String(80), nullable=False)
    amount = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    tx_date = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    farm = relationship("Farm", back_populates="transactions")


class RecommendationHistory(Base):
    """Audit trail of ML and advisory decision-support queries."""

    __tablename__ = "recommendation_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    module_type = Column(String(30), nullable=False, index=True)
    input_summary = Column(Text, nullable=False)
    prediction_output = Column(Text, nullable=False)
    confidence_or_notes = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class WeatherCache(Base):
    """Persistent cache for live weather responses with explicit timestamps."""

    __tablename__ = "weather_cache"

    id = Column(Integer, primary_key=True, index=True)
    location_key = Column(String(180), unique=True, index=True, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    provider = Column(String(60), nullable=False)
    payload_json = Column(Text, nullable=False)
    fetched_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class PlantReport(Base):
    """Stored A-Z Plant Doctor intelligence report."""

    __tablename__ = "plant_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="SET NULL"), nullable=True, index=True)
    plant_name = Column(String(120), nullable=False)
    scientific_name = Column(String(150), nullable=True)
    plant_part = Column(String(60), nullable=False, default="leaf")
    health_status = Column(String(60), nullable=False)
    status_color = Column(String(20), nullable=False, default="yellow")
    disease_name = Column(String(150), nullable=True)
    severity = Column(String(80), nullable=True)
    confidence = Column(Float, nullable=False, default=0.0)
    image_hash = Column(String(64), nullable=True, index=True)
    report_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    followups = relationship("PlantFollowUp", back_populates="report", cascade="all, delete-orphan")


class PlantFollowUp(Base):
    """Follow-up recovery tracking entry for a PlantReport."""

    __tablename__ = "plant_followups"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("plant_reports.id", ondelete="CASCADE"), nullable=False, index=True)
    treatment_applied = Column(String(200), nullable=True)
    observed_change = Column(Text, nullable=False)
    image_hash = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    report = relationship("PlantReport", back_populates="followups")


class SoilReport(Base):
    """Laboratory soil test & nutrient intelligence history."""

    __tablename__ = "soil_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="SET NULL"), nullable=True, index=True)
    crop_name = Column(String(100), nullable=False)
    nitrogen = Column(Float, nullable=False)
    phosphorus = Column(Float, nullable=False)
    potassium = Column(Float, nullable=False)
    ph = Column(Float, nullable=False)
    moisture = Column(Float, nullable=True)
    organic_matter = Column(Float, nullable=True)
    ec = Column(Float, nullable=True)
    summary = Column(Text, nullable=False)
    report_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class IrrigationRecord(Base):
    """Smart irrigation advisory and FAO-56 ET0 calculation log."""

    __tablename__ = "irrigation_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id", ondelete="SET NULL"), nullable=True, index=True)
    crop_name = Column(String(100), nullable=False)
    growth_stage = Column(String(60), nullable=False)
    soil_type = Column(String(60), nullable=False)
    et0_mm = Column(Float, nullable=True)
    action = Column(String(80), nullable=False)
    notes = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Notification(Base):
    """In-app alerts, reminders, and weather/crop warnings."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(40), nullable=False, default="general")
    severity = Column(String(20), nullable=False, default="info")
    is_read = Column(Boolean, nullable=False, default=False)
    action_url = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class AIConversation(Base):
    """Stored AgroNexa AI voice/chat conversation turns."""

    __tablename__ = "ai_conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    session_id = Column(String(80), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    language = Column(String(20), nullable=False, default="en")
    content = Column(Text, nullable=False)
    tools_used = Column(Text, nullable=True)
    source_refs = Column(Text, nullable=True)
    provider = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class UserPreference(Base):
    """Per-user appearance, AI execution, hardware, and notification settings."""

    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    theme = Column(String(20), nullable=False, default="system")
    performance_mode = Column(String(30), nullable=False, default="automatic")
    ai_execution_mode = Column(String(20), nullable=False, default="hybrid")
    preferred_language = Column(String(20), nullable=False, default="en")
    low_bandwidth = Column(Boolean, nullable=False, default=False)
    notifications_enabled = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
