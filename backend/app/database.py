"""Database configuration, session management, and lightweight schema migration."""

import os
from typing import Generator

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./agronexa.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure proper cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _apply_safe_sqlite_migrations() -> None:
    """Add new nullable columns to existing SQLite tables without losing user data."""
    if not DATABASE_URL.startswith("sqlite"):
        return

    expected_columns = {
        "users": {
            "role": "VARCHAR(30) NOT NULL DEFAULT 'farmer'",
            "location": "VARCHAR(150)",
        },
        "farms": {
            "user_id": "INTEGER",
            "notes": "TEXT",
        },
        "crops": {
            "planting_date": "VARCHAR(30)",
            "growth_stage": "VARCHAR(60)",
            "harvest_yield_kg": "FLOAT",
        },
        "recommendation_history": {
            "user_id": "INTEGER",
        },
        "plant_reports": {"user_id": "INTEGER"},
        "soil_reports": {"user_id": "INTEGER"},
        "irrigation_records": {"user_id": "INTEGER"},
        "notifications": {"user_id": "INTEGER"},
        "ai_conversations": {"user_id": "INTEGER", "source_refs": "TEXT", "provider": "VARCHAR(100)"},
    }

    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    with engine.begin() as conn:
        for table_name, cols in expected_columns.items():
            if table_name not in existing_tables:
                continue
            current_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_ddl in cols.items():
                if col_name not in current_cols:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))
                if col_name == "user_id":
                    conn.execute(text(f"CREATE INDEX IF NOT EXISTS ix_{table_name}_user_id ON {table_name} (user_id)"))


def init_db() -> None:
    """Create all database tables and apply safe additive migrations."""
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _apply_safe_sqlite_migrations()


def check_db_connection() -> bool:
    """Verify database connectivity with a lightweight query."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
