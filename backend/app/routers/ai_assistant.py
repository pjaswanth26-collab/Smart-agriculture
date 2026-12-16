"""AgroNexa AI conversational voice/text assistant endpoints."""

from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AIConversation
from app.models import User
from app.routers.auth import require_current_user
from app.services.ai_assistant import SUPPORTED_LANGUAGES, handle_ai_chat

router = APIRouter(prefix="/api/ai", tags=["AgroNexa AI"])


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    session_id: str = Field(default="default", min_length=1, max_length=80)
    language: str = Field(default="en", min_length=2, max_length=10)
    city: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    confirm_reminder: bool = False
    ai_execution_mode: str = Field(default="hybrid")


@router.get("/languages")
def list_supported_languages() -> dict:
    """Return supported voice/chat languages and BCP-47 speech codes."""
    return {"languages": SUPPORTED_LANGUAGES}


@router.post("/chat")
async def chat_with_agronexa(
    payload: AIChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> dict:
    """Process a farmer's voice/text message with tool-calling and conversation persistence."""
    recent = (
        db.query(AIConversation)
        .filter(AIConversation.user_id == current_user.id, AIConversation.session_id == payload.session_id)
        .order_by(AIConversation.id.desc())
        .limit(6)
        .all()
    )
    result = await handle_ai_chat(
        db=db,
        message=payload.message,
        language=payload.language,
        city=payload.city,
        lat=payload.lat,
        lon=payload.lon,
        user_id=current_user.id,
        confirm_reminder=payload.confirm_reminder,
        ai_execution_mode=payload.ai_execution_mode,
        recent_turns=[{"role": turn.role, "content": turn.content[:600]} for turn in reversed(recent)],
    )

    db.add(
        AIConversation(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="user",
            language=payload.language if payload.language in SUPPORTED_LANGUAGES else "en",
            content=payload.message,
        )
    )
    db.add(
        AIConversation(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="assistant",
            language=result["language"],
            content=result["reply"],
            tools_used=json.dumps(result["tools_used"]),
            source_refs=json.dumps(result["knowledge_sources"]),
            provider=result["provider"],
        )
    )
    db.commit()
    return result


@router.get("/history")
def get_chat_history(
    session_id: str = Query(default="default"),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> List[dict]:
    """Retrieve conversation turns for a given session."""
    rows = (
        db.query(AIConversation)
        .filter(AIConversation.session_id == session_id, AIConversation.user_id == current_user.id)
        .order_by(AIConversation.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "role": r.role,
            "language": r.language,
            "provider": r.provider,
            "content": r.content,
            "tools_used": json.loads(r.tools_used) if r.tools_used else [],
            "knowledge_sources": json.loads(r.source_refs) if r.source_refs else [],
            "created_at": r.created_at,
        }
        for r in reversed(rows)
    ]
