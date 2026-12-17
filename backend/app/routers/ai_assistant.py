"""AgroNexa AI conversational voice/text assistant endpoints."""

from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from fastapi.responses import Response
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.models import AIConversation
from app.models import User
from app.routers.auth import require_current_user
from app.services import local_speech, local_voice, online_voice
from app.services.ai_assistant import (
    AIReplyUnavailable,
    SUPPORTED_LANGUAGES,
    UnsupportedReplyLanguage,
    handle_ai_chat,
    normalize_language,
)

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


@router.get("/speech-status")
def speech_status(_: User = Depends(require_current_user)) -> dict:
    return {
        "local_available": local_speech.available(),
        "local_languages": sorted(local_speech.available_languages() & SUPPORTED_LANGUAGES.keys()),
        "local_voices": [locale for locale in local_voice.VOICES if local_voice.available(locale)],
        "online_voices": list(online_voice.VOICES) if online_voice.enabled() else [],
    }


class SpeechText(BaseModel):
    text: str = Field(min_length=1, max_length=650)


class LocalSpeechRequest(SpeechText):
    language: str = Field(max_length=10)


async def _speak_locally(text: str, locale: str) -> Response:
    if locale not in local_voice.VOICES:
        raise HTTPException(422, "This language has no local voice. Try a browser voice or read the reply.")
    if not local_voice.available(locale):
        raise HTTPException(503, "The selected local voice is unavailable.")
    try:
        audio = await run_in_threadpool(local_voice.synthesize, text, locale)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, "The local voice could not generate audio.") from exc
    return Response(audio, media_type="audio/wav", headers={"Cache-Control": "no-store"})


@router.post("/speak")
async def speak(payload: LocalSpeechRequest, _: User = Depends(require_current_user)) -> Response:
    language = normalize_language(payload.language)
    if language not in SUPPORTED_LANGUAGES:
        raise HTTPException(422, "Select a supported speech language.")
    return await _speak_locally(payload.text, SUPPORTED_LANGUAGES[language]["speech_code"])


@router.post("/speak-kannada")
async def speak_kannada(payload: SpeechText, _: User = Depends(require_current_user)) -> Response:
    return await _speak_locally(payload.text, "kn-IN")


@router.post("/speak-online")
async def speak_online(payload: LocalSpeechRequest, _: User = Depends(require_current_user)) -> Response:
    if not online_voice.enabled():
        raise HTTPException(503, "Online voices are disabled on this server.")
    language = normalize_language(payload.language)
    locale = SUPPORTED_LANGUAGES.get(language, {}).get("speech_code")
    if locale not in online_voice.VOICES:
        raise HTTPException(422, "This language has no configured online voice.")
    try:
        audio = await online_voice.synthesize(payload.text, locale)
    except Exception as exc:
        raise HTTPException(503, "The online voice service could not respond. Try again or switch to a local voice.") from exc
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


@router.post("/transcribe")
async def transcribe_question(
    audio: UploadFile = File(...),
    language: str = Form(default="en", max_length=10),
    _: User = Depends(require_current_user),
) -> dict:
    language = normalize_language(language)
    if language not in SUPPORTED_LANGUAGES:
        raise HTTPException(422, "Select a supported speech language.")
    if not local_speech.available():
        raise HTTPException(503, "The local speech model is not installed on the server. You can type your question.")
    if language not in local_speech.available_languages():
        raise HTTPException(422, "The installed local speech model cannot listen in this language. Try browser speech or type your question.")
    limit = 4 * 1024 * 1024
    recording = await audio.read(limit + 1)
    if not recording or len(recording) > limit:
        raise HTTPException(400, "Record a short question under 4 MB.")
    try:
        transcript = await run_in_threadpool(local_speech.transcribe, recording, language)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except ImportError as exc:
        raise HTTPException(503, "The local speech dependencies could not load.") from exc
    except (RuntimeError, OSError) as exc:
        raise HTTPException(400, "The recording could not be transcribed. Try recording again.") from exc
    if not transcript:
        raise HTTPException(422, "No clear speech was heard. Move closer to the microphone and try again.")
    return {"transcript": transcript}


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
    language = normalize_language(payload.language)
    if language is None:
        raise HTTPException(422, "Select a supported language from the assistant language list.")
    try:
        result = await handle_ai_chat(
            db=db,
            message=payload.message,
            language=language,
            city=payload.city,
            lat=payload.lat,
            lon=payload.lon,
            user_id=current_user.id,
            confirm_reminder=payload.confirm_reminder,
            ai_execution_mode=payload.ai_execution_mode,
            recent_turns=[{"role": turn.role, "content": turn.content[:600]} for turn in reversed(recent)],
        )
    except AIReplyUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except UnsupportedReplyLanguage as exc:
        raise HTTPException(422, str(exc)) from exc

    db.add(
        AIConversation(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="user",
            language=result["language"] if language == "auto" else language,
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

