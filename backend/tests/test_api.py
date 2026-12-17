"""Automated FastAPI TestClient verification suite for AgroNexa backend."""

import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

# Ensure backend package is importable when running pytest from backend/ or repo root
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Isolate test database in a temporary file
TEST_DB_PATH = BACKEND_DIR / "test_agronexa.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH}"
os.environ["WEATHER_API_KEY"] = ""
os.environ["SECRET_KEY"] = "test-only-key-not-for-production-123456789"

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.routers.auth import create_access_token  # noqa: E402


def setup_module(module):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = User(name="API Test Farmer", email="api-test@example.com", hashed_password="test-hash")
        other_user = User(name="Other Farmer", email="other-test@example.com", hashed_password="test-hash")
        db.add_all([user, other_user])
        db.commit()
        db.refresh(user)
        db.refresh(other_user)
        module.test_user_id = user.id
        module.other_user_id = other_user.id
    finally:
        db.close()


def teardown_module(module):
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


client = TestClient(app)
client.headers["Authorization"] = f"Bearer {create_access_token(1)}"
other_client = TestClient(app, headers={"Authorization": f"Bearer {create_access_token(2)}"})


def test_private_routes_require_authentication():
    assert client.get("/api/farms", headers={"Authorization": ""}).status_code == 401
    assert client.get("/api/soil-reports", headers={"Authorization": ""}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": ""}).status_code == 401


def test_farm_and_crop_data_are_isolated_by_account():
    created = client.post("/api/farms", json={
        "farmer_name": "Owner One", "farm_name": "Private Farm", "location": "Pune",
        "area_acres": 2.0, "soil_type": "Loam",
    })
    assert created.status_code == 201, created.text
    farm_id = created.json()["id"]

    assert other_client.get("/api/farms").json() == []
    assert other_client.get(f"/api/farms/{farm_id}").status_code == 404
    assert other_client.post("/api/crops", json={
        "farm_id": farm_id, "crop_name": "Rice", "season": "Kharif",
        "cultivated_area": 1.0, "status": "Active",
    }).status_code == 404


def test_root_and_health():
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert "AgroNexa" in root_resp.json()["name"]

    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    data = health_resp.json()
    assert data["status"] == "healthy"
    assert data["database_connected"] is True


def test_farm_and_crop_crud():
    # Create Farm
    farm_payload = {
        "farmer_name": "Ramesh Kulkarni",
        "farm_name": "Sahyadri Green Plot",
        "location": "Pune, Maharashtra",
        "area_acres": 5.5,
        "soil_type": "Black Cotton",
    }
    res = client.post("/api/farms", json=farm_payload)
    assert res.status_code == 201
    farm = res.json()
    farm_id = farm["id"]
    assert farm["farm_name"] == "Sahyadri Green Plot"

    # List Farms
    list_res = client.get("/api/farms")
    assert list_res.status_code == 200
    assert any(f["id"] == farm_id for f in list_res.json())

    # Create Crop linked to Farm
    crop_payload = {
        "farm_id": farm_id,
        "crop_name": "Soybean",
        "season": "Kharif",
        "cultivated_area": 3.0,
        "status": "Active",
    }
    crop_res = client.post("/api/crops", json=crop_payload)
    assert crop_res.status_code == 201
    crop_id = crop_res.json()["id"]
    assert crop_res.json()["farm_name"] == "Sahyadri Green Plot"

    # Invalid farm_id returns 404
    bad_crop = client.post(
        "/api/crops",
        json={
            "farm_id": 999999,
            "crop_name": "Wheat",
            "season": "Rabi",
            "cultivated_area": 1.5,
            "status": "Planned",
        },
    )
    assert bad_crop.status_code == 404

    # Invalid season returns 422
    bad_season = client.post(
        "/api/crops",
        json={
            "farm_id": farm_id,
            "crop_name": "Wheat",
            "season": "Monsoon",
            "cultivated_area": 1.5,
            "status": "Planned",
        },
    )
    assert bad_season.status_code == 422

    # Delete Crop & Farm
    assert client.delete(f"/api/crops/{crop_id}").status_code == 200
    assert client.delete(f"/api/farms/{farm_id}").status_code == 200
    assert client.delete(f"/api/farms/{farm_id}").status_code == 404


def test_ml_recommend_crop_and_fertilizer():
    rec_res = client.post(
        "/api/recommend-crop",
        json={
            "N": 82,
            "P": 48,
            "K": 40,
            "temperature": 24.0,
            "humidity": 82.0,
            "ph": 6.4,
            "rainfall": 230.0,
        },
    )
    assert rec_res.status_code == 200
    rec_data = rec_res.json()
    assert rec_data["recommended_crop"]
    assert rec_data["confidence"] > 0
    assert "Preliminary decision-support guidance only" in rec_data["disclaimer"]

    fert_res = client.post(
        "/api/fertilizer-guidance",
        json={"N": 35, "P": 50, "K": 45, "ph": 5.4, "crop_name": "Rice"},
    )
    assert fert_res.status_code == 200
    fert_data = fert_res.json()
    assert len(fert_data["nutrient_statuses"]) == 3
    n_status = next(item for item in fert_data["nutrient_statuses"] if item["nutrient"] == "N")
    assert n_status["status"] == "Low"
    assert "Preliminary decision-support guidance only" in fert_data["disclaimer"]


def test_disease_detection_and_weather_and_history(monkeypatch):
    # Create synthetic green leaf image in memory
    img = Image.new("RGB", (256, 256), color=(34, 150, 48))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    disease_res = client.post(
        "/api/detect-disease",
        files={"file": ("leaf_sample.png", buf, "image/png")},
    )
    assert disease_res.status_code == 200
    disease_data = disease_res.json()
    assert disease_data["predicted_class"] in {
        "Healthy",
        "Early Blight",
        "Late Blight",
        "Leaf Spot",
        "Powdery Mildew",
        "Inconclusive",
    }
    if disease_data["predicted_class"] == "Inconclusive":
        assert disease_data["confidence"] == 0
    assert disease_data["image_metadata"]["preprocessed_shape"] == [224, 224, 3]
    assert "Preliminary decision-support guidance only" in disease_data["disclaimer"]
    # Reject non-image upload
    bad_upload = client.post(
        "/api/detect-disease",
        files={"file": ("notes.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad_upload.status_code == 400

    # Weather + irrigation. Stub the provider boundary so this test is
    # deterministic and does not depend on internet access or real weather.
    async def fake_live_weather(**kwargs):
        return {
            "location": "Pune, Maharashtra",
            "country": "IN",
            "provider": "Open-Meteo",
            "source": "live",
            "is_stale": False,
            "last_updated": "2026-01-01T00:00:00+00:00",
            "temperature_c": 27.0,
            "feels_like_c": 28.0,
            "humidity_pct": 60.0,
            "wind_kmh": 10.0,
            "condition": "Partly Cloudy",
            "rainfall_mm_24h": 1.0,
            "forecast_3day": [
                {"day": f"Day {i}", "condition": "Clear", "temp_min_c": 20.0, "temp_max_c": 30.0,
                 "humidity_pct": 60.0, "rain_mm": 0.0}
                for i in range(1, 4)
            ],
            "forecast_7day": [],
            "hourly_forecast": [],
            "agricultural_advisories": [],
            "irrigation_advice": "Check soil moisture before watering.",
            "irrigation_action": "Monitor Soil Moisture",
        }

    monkeypatch.setattr("app.routers.weather.get_live_or_cached_weather", fake_live_weather)
    weather_res = client.get("/api/weather", params={"city": "Pune", "save_history": "true"})
    assert weather_res.status_code == 200
    w_data = weather_res.json()
    assert w_data["source"] == "live"
    assert len(w_data["forecast_3day"]) == 3
    assert "Preliminary decision-support guidance only" in w_data["disclaimer"]

    # History contains logged entries
    hist_res = client.get("/api/history", params={"limit": 10})
    assert hist_res.status_code == 200
    modules = {entry["module_type"] for entry in hist_res.json()}
    assert {"crop", "fertilizer", "disease", "irrigation"}.issubset(modules)


def test_authentication():
    payload = {"name": "Test Farmer", "email": "farmer@example.com", "password": "test-password-123"}
    registered = client.post("/api/auth/register", json=payload)
    assert registered.status_code == 200, registered.text
    assert "hashed_password" not in registered.json()["user"]
    assert client.post("/api/auth/register", json=payload).status_code == 400
    login = client.post("/api/auth/login", json={"email": payload["email"], "password": payload["password"]})
    assert login.status_code == 200, login.text
    assert client.post("/api/auth/login", json={"email": payload["email"], "password": "wrong"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": ""}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer invalid"}).status_code == 401
    me = client.get("/api/auth/me", headers={"Authorization": "Bearer " + login.json()["access_token"]})
    assert me.status_code == 200, me.text
    assert me.json()["email"] == payload["email"]


def plant_upload(raw=None):
    if raw is None:
        raw = Path(__file__).with_name("plant_sample.jpg").read_bytes()
    return ("files", ("sample.jpg", raw, "image/jpeg"))


def vision_payload(**overrides):
    return {
        "subject": "plant",
        "identity_certainty": "high",
        "common_name": "Tomato",
        "scientific_name": "Solanum lycopersicum",
        "family": "Solanaceae",
        "health": "visible stress",
        "observations": ["Pale winding marks on a leaf"],
        "diseases": [],
        "pests": [{"name": "Possible leaf miner", "evidence": "Pale winding marks", "severity": "unknown", "certainty": "moderate"}],
        "nutrients": [],
        "alternatives": ["Physical damage"],
        "limitations": ["No insect was confirmed"],
        **overrides,
    }


def test_plant_doctor_multiphoto_gemini_and_privacy(monkeypatch):
    import json
    from contextlib import asynccontextmanager
    from types import SimpleNamespace

    from app.services import plant_vision

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test-model")

    async def respond(model, contents, config):
        assert model == "gemini-test-model"
        images = [part.inline_data for part in contents if part.inline_data]
        assert len(images) == 3
        for item in images:
            assert item.mime_type == "image/jpeg"
            with Image.open(io.BytesIO(item.data)) as decoded:
                assert decoded.format == "JPEG"
                assert decoded.width > 64
        assert config.response_mime_type == "application/json"
        assert "Kannada" in config.system_instruction
        return SimpleNamespace(
            candidates=[SimpleNamespace(finish_reason=plant_vision.types.FinishReason.STOP)],
            text=json.dumps(vision_payload(treatments=["Confirm the cause before treatment."], prevention=["Check leaves regularly."])),
        )

    @asynccontextmanager
    async def sdk_context():
        yield SimpleNamespace(models=SimpleNamespace(generate_content=respond))

    def make_client(api_key, http_options):
        assert api_key == "test-key"
        assert http_options.timeout == 25000
        return SimpleNamespace(aio=sdk_context())

    monkeypatch.setattr(plant_vision.genai, "Client", make_client)
    uploads = [plant_upload()]
    with Image.open(io.BytesIO(plant_upload()[1][1])) as image:
        for image_format in ("PNG", "WEBP"):
            encoded = io.BytesIO()
            image.save(encoded, image_format)
            uploads.append(("files", (f"sample.{image_format.lower()}", encoded.getvalue(), f"image/{image_format.lower()}")))
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    monkeypatch.setenv("OLLAMA_VISION_MODEL", "gemma3:4b")
    result = client.post("/api/plant-doctor/analyze", files=uploads, data={"language": "kn-IN", "ai_execution_mode": "auto"})
    assert result.status_code == 200, result.text
    report = result.json()
    assert report["images_analyzed"] == 3
    assert report["language"] == "kn-IN"
    assert report["sections"]["A_identification"]["common_name"] == "Tomato"
    assert report["sections"]["B_health_assessment"]["findings"]["pests"][0]["name"] == "Possible leaf miner"
    assert report["sections"]["A_identification"]["confidence"] is None
    assert "Check leaves regularly." in report["sections"]["E_precautions_and_prevention"]
    report_id = report["report_id"]
    assert any(item["id"] == report_id for item in client.get("/api/plant-doctor/reports").json())
    assert not any(item["id"] == report_id for item in other_client.get("/api/plant-doctor/reports").json())
    assert client.get("/api/plant-doctor/reports", headers={"Authorization": ""}).status_code == 401
    path = f"/api/plant-doctor/reports/{report_id}/followup"
    assert other_client.post(path, json={"observed_change": "New growth"}).status_code == 404
    assert client.post(path, json={"observed_change": "New growth"}).status_code == 201


def test_plant_doctor_no_key_and_blur(monkeypatch):
    from PIL import ImageFilter

    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()], data={
        "crop_hint": "Mango", "ai_execution_mode": "hybrid",
    })
    assert result.status_code == 503
    assert "GEMINI_API_KEY" in result.json()["detail"]
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()], data={
        "crop_hint": "Mango", "ai_execution_mode": "local",
    })
    assert result.status_code == 200, result.text
    assert result.json()["analysis_mode"]["vision_status"] == "not_requested"
    assert result.json()["sections"]["A_identification"]["common_name"] == "Unidentified plant"
    image = Image.open(io.BytesIO(plant_upload()[1][1]))
    output = io.BytesIO()
    image.filter(ImageFilter.GaussianBlur(28)).save(output, "JPEG")
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload(output.getvalue())])
    assert result.status_code == 400, result.text
    assert "sharp detail" in result.json()["detail"]


def test_plant_doctor_provider_failure_and_uncertainty(monkeypatch):
    from app.services.plant_vision import GeminiVision, VisionAssessment, VisionUnavailable

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    async def offline(*args):
        raise VisionUnavailable

    monkeypatch.setattr(GeminiVision, "assess", offline)
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()])
    assert result.status_code == 503
    assert "could not complete" in result.json()["detail"]

    async def uncertain(*args):
        return VisionAssessment.model_validate(vision_payload(identity_certainty="low"))

    monkeypatch.setattr(GeminiVision, "assess", uncertain)
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()])
    assert result.json()["sections"]["A_identification"]["scientific_name"] is None

    async def unrelated(*args):
        return VisionAssessment.model_validate(vision_payload(subject="unrelated"))

    monkeypatch.setattr(GeminiVision, "assess", unrelated)
    from PIL import ImageDraw
    image = Image.new("RGB", (400, 400), "#7891ad")
    draw = ImageDraw.Draw(image)
    draw.rectangle((45, 50, 355, 350), fill="#ba9c7b", outline="#343434", width=12)
    draw.line((45, 50, 355, 350), fill="#764249", width=9)
    output = io.BytesIO()
    image.save(output, "JPEG")
    assert client.post("/api/plant-doctor/analyze", files=[plant_upload(output.getvalue())]).status_code == 400


@pytest.mark.parametrize(("provider_code", "expected_code", "message"), [
    (400, 503, "API key"),
    (429, 429, "quota"),
    (504, 504, "timed out"),
    (503, 503, "could not complete"),
])
def test_plant_doctor_provider_errors_are_actionable_and_private(monkeypatch, provider_code, expected_code, message):
    from contextlib import asynccontextmanager
    from types import SimpleNamespace

    from app.services import plant_vision

    monkeypatch.setenv("GEMINI_API_KEY", "private-test-key")
    before = client.get("/api/plant-doctor/reports").json()

    async def respond(**kwargs):
        raise plant_vision.errors.ClientError(provider_code, {
            "error": {"message": "Invalid API key: private-test-key" if provider_code == 400 else "private-test-key"},
        })

    @asynccontextmanager
    async def sdk_context():
        yield SimpleNamespace(models=SimpleNamespace(generate_content=respond))

    monkeypatch.setattr(plant_vision.genai, "Client", lambda **kwargs: SimpleNamespace(aio=sdk_context()))
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()])
    assert result.status_code == expected_code, result.text
    assert message in result.json()["detail"]
    assert "private-test-key" not in result.text
    assert client.get("/api/plant-doctor/reports").json() == before


def test_plant_doctor_rejects_spoofed_mime_and_oversized_images():
    path = "/api/plant-doctor/analyze"
    mismatched = ("files", ("sample.png", plant_upload()[1][1], "image/png"))
    assert client.post(path, files=[mismatched]).status_code == 415
    corrupt = ("files", ("sample.jpg", b"\xff\xd8\xffcorrupt", "image/jpeg"))
    assert client.post(path, files=[corrupt]).status_code == 400
    oversized = ("files", ("sample.jpg", b"x" * (10 * 1024 * 1024 + 1), "image/jpeg"))
    assert client.post(path, files=[oversized]).status_code == 413


def test_plant_doctor_auto_uses_local_vision_without_a_gemini_key(monkeypatch):
    import base64
    import json

    import httpx
    from app.services import plant_vision

    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    monkeypatch.setenv("OLLAMA_VISION_MODEL", "gemma3:4b")
    original_client = httpx.AsyncClient

    def respond(request):
        assert str(request.url) == "http://127.0.0.1:11434/api/generate"
        body = json.loads(request.content)
        assert body["model"] == "gemma3:4b"
        assert "Tamil" in (body.get("system") or body["prompt"])
        assert "subject" in body["format"]["required"]
        with Image.open(io.BytesIO(base64.b64decode(body["images"][0]))) as image:
            assert image.format == "JPEG" and max(image.size) <= 480
        answer = ({"subject": "plant", "visual_evidence": "A leaf is visible."}
                  if "visual_evidence" in body["format"]["required"] else vision_payload())
        return httpx.Response(200, json={"response": json.dumps(answer), "done_reason": "stop"})

    monkeypatch.setattr(plant_vision.httpx, "AsyncClient", lambda **kwargs: original_client(
        transport=httpx.MockTransport(respond), **kwargs,
    ))
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()], data={
        "language": "ta-IN", "ai_execution_mode": "auto",
    })
    assert result.status_code == 200, result.text
    report = result.json()
    assert report["images_analyzed"] == 1
    assert report["model_used"] == "Ollama local vision (gemma3:4b)"
    assert report["sections"]["A_identification"]["confidence"] is None


def test_plant_doctor_local_vision_failure_does_not_save_a_report(monkeypatch):
    import httpx
    from app.services import plant_vision

    before = client.get("/api/plant-doctor/reports").json()
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://localhost:11434")
    monkeypatch.setenv("OLLAMA_VISION_MODEL", "missing-model")
    original_client = httpx.AsyncClient
    monkeypatch.setattr(plant_vision.httpx, "AsyncClient", lambda **kwargs: original_client(
        transport=httpx.MockTransport(lambda request: httpx.Response(404)), **kwargs,
    ))
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()], data={"ai_execution_mode": "ollama"})
    assert result.status_code == 503
    assert "OLLAMA_VISION_MODEL" in result.json()["detail"]
    assert client.get("/api/plant-doctor/reports").json() == before


def test_plant_doctor_stops_when_local_model_cannot_verify_a_plant(monkeypatch):
    import json

    import httpx
    from app.services import plant_vision

    before = client.get("/api/plant-doctor/reports").json()
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://localhost:11434")
    monkeypatch.setenv("OLLAMA_VISION_MODEL", "gemma3:4b")
    original_client = httpx.AsyncClient
    calls = []

    def respond(request):
        calls.append(request)
        answer = {"subject": "unclear", "visual_evidence": "A square with vertical lines inside."}
        return httpx.Response(200, json={"response": json.dumps(answer)})

    monkeypatch.setattr(plant_vision.httpx, "AsyncClient", lambda **kwargs: original_client(
        transport=httpx.MockTransport(respond), **kwargs,
    ))
    result = client.post("/api/plant-doctor/analyze", files=[plant_upload()], data={"ai_execution_mode": "ollama"})
    assert result.status_code == 400
    assert "could not verify a plant" in result.json()["detail"]
    assert len(calls) == 1
    assert client.get("/api/plant-doctor/reports").json() == before


def test_ai_chat_uses_only_owner_history_and_preserves_reply_provider(monkeypatch):
    from app.services import ai_assistant

    captured = []

    async def fake_provider(**kwargs):
        captured.append(kwargs)
        return {"reply": "Check your farm records.", "provider": "Test provider"}

    monkeypatch.setattr(ai_assistant, "_call_configured_llm", fake_provider)
    payload = {"session_id": "voice-test", "message": "Private crop question"}
    assert other_client.post("/api/ai/chat", json=payload).status_code == 200
    assert client.post("/api/ai/chat", json={**payload, "message": "Tell me about my farms"}).status_code == 200
    followup = client.post("/api/ai/chat", json={**payload, "message": "What about the soil?"})
    assert followup.status_code == 200
    assert followup.json()["provider"] == "Test provider"
    previous = captured[-1]["recent_turns"]
    assert any(turn["content"] == "Tell me about my farms" for turn in previous)
    assert all(turn["content"] != "Private crop question" for turn in previous)
    history = client.get("/api/ai/history", params={"session_id": "voice-test", "limit": 2})
    assert history.json()[0]["content"] == "What about the soil?"
    assert history.json()[1]["provider"] == "Test provider"
    assert client.post("/api/ai/chat", json=payload, headers={"Authorization": ""}).status_code == 401


def test_ai_chat_explains_missing_credentials_and_keeps_english_local_guidance(monkeypatch):
    for key in ("GEMINI_API_KEY", "OPENAI_API_KEY", "OLLAMA_BASE_URL"):
        monkeypatch.delenv(key, raising=False)
    response = client.post("/api/ai/chat", json={
        "session_id": "voice-fallback", "message": "pest prevention", "language": "kn",
    })
    assert response.status_code == 503, response.text
    assert "configured Gemini, OpenAI, or Ollama" in response.json()["detail"]
    assert client.get("/api/ai/history", params={"session_id": "voice-fallback"}).json() == []

    response = client.post("/api/ai/chat", json={
        "session_id": "voice-fallback", "message": "pest prevention", "language": "en-IN",
    })
    assert response.status_code == 200, response.text
    result = response.json()
    assert "credentials" in result["notice"]
    assert result["provider"] == "Grounded Local Tool Engine"
    assert result["speech_code"] == "en-IN"
    assert "Inspect leaf undersides" in result["reply"]
    history = client.get("/api/ai/history", params={"session_id": "voice-fallback"}).json()
    assert [turn["language"] for turn in history] == ["en", "en"]


def test_ai_chat_provider_http_failure_returns_local_reply(monkeypatch):
    import httpx
    from app.services import ai_assistant

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OLLAMA_BASE_URL", raising=False)
    real_client = httpx.AsyncClient

    def unavailable(request):
        assert request.headers["x-goog-api-key"] == "test-key"
        return httpx.Response(503)

    monkeypatch.setattr(ai_assistant.httpx, "AsyncClient", lambda **kwargs: real_client(
        transport=httpx.MockTransport(unavailable), **kwargs
    ))
    result = client.post("/api/ai/chat", json={"message": "How do I manage pests?", "session_id": "voice-provider-failure"})
    assert result.status_code == 200
    assert result.json()["provider"] == "Grounded Local Tool Engine"


def test_voice_transcription_requires_sign_in_and_handles_empty_results(monkeypatch):
    from app.services import local_speech

    clip = {"audio": ("test.webm", b"sample audio", "audio/webm")}
    path = "/api/ai/transcribe"
    assert client.post(path, files=clip, headers={"Authorization": ""}).status_code == 401

    monkeypatch.setattr(local_speech, "available", lambda: False)
    assert client.post(path, files=clip).status_code == 503
    monkeypatch.setattr(local_speech, "available", lambda: True)
    monkeypatch.setattr(local_speech, "available_languages", lambda: {"en"})
    unavailable = client.post(path, files=clip, data={"language": "sat-IN"})
    assert unavailable.status_code == 422
    assert "cannot listen" in unavailable.json()["detail"]
    monkeypatch.setattr(local_speech, "transcribe", lambda audio, language: "")
    assert client.post(path, files=clip).status_code == 422
    monkeypatch.setattr(local_speech, "transcribe", lambda audio, language: "How can I prevent pests?")
    assert client.post(path, files=clip).json() == {"transcript": "How can I prevent pests?"}


def test_local_kannada_voice_requires_sign_in_and_returns_audio(monkeypatch):
    from app.services import local_voice

    path = "/api/ai/speak-kannada"
    question = {"text": "ನಮಸ್ಕಾರ"}
    assert client.post(path, json=question, headers={"Authorization": ""}).status_code == 401
    monkeypatch.setattr(local_voice, "available", lambda locale: False)
    assert client.post(path, json=question).status_code == 503
    monkeypatch.setattr(local_voice, "available", lambda locale: locale == "kn-IN")
    monkeypatch.setattr(local_voice, "synthesize", lambda text, locale: b"RIFF-test")
    result = client.post(path, json=question)
    assert result.headers["content-type"] == "audio/wav"
    assert result.content == b"RIFF-test"


@pytest.mark.parametrize(("locale", "text"), [
    ("te-IN", "మట్టిలో తేమను చూడండి."),
    ("hi-IN", "मिट्टी की नमी देखें।"),
    ("ta-IN", "மண்ணின் ஈரத்தைச் சரிபாருங்கள்."),
])
def test_local_voice_routes_to_selected_language(monkeypatch, locale, text):
    from app.services import local_voice

    monkeypatch.setattr(local_voice, "available", lambda value: value == locale)

    def synthesize(value, voice):
        assert (value, voice) == (text, locale)
        return b"RIFF-language-test"

    monkeypatch.setattr(local_voice, "synthesize", synthesize)
    assert client.get("/api/ai/speech-status").json()["local_voices"] == [locale]
    path = "/api/ai/speak"
    payload = {"text": text, "language": locale}
    assert client.post(path, json=payload, headers={"Authorization": ""}).status_code == 401
    assert client.post(path, json={**payload, "language": "mr-IN"}).status_code == 422
    result = client.post(path, json=payload)
    assert result.status_code == 200
    assert result.headers["content-type"] == "audio/wav"
    assert result.content == b"RIFF-language-test"


def test_local_voice_rejects_text_in_another_script_before_loading_model():
    from app.services import local_voice

    with pytest.raises(ValueError, match="needs Tamil text"):
        local_voice.synthesize("Check your soil.", "ta-IN")


@pytest.mark.parametrize("locale", ["te-IN", "hi-IN", "ta-IN", "kn-IN"])
def test_online_voice_is_opt_in_and_routes_the_selected_language(monkeypatch, locale):
    from app.services import online_voice

    path = "/api/ai/speak-online"
    payload = {"text": "Synthetic sample NPK.", "language": locale}
    monkeypatch.setattr(online_voice, "enabled", lambda: False)
    assert client.post(path, json=payload).status_code == 503
    assert client.get("/api/ai/speech-status").json()["online_voices"] == []
    monkeypatch.setattr(online_voice, "enabled", lambda: True)

    async def synthesize(text, voice_locale):
        assert (text, voice_locale) == (payload["text"], locale)
        return b"test-mp3"

    monkeypatch.setattr(online_voice, "synthesize", synthesize)
    assert client.post(path, json=payload, headers={"Authorization": ""}).status_code == 401
    assert client.post(path, json={**payload, "language": "ur-IN"}).status_code == 422
    result = client.post(path, json=payload)
    assert result.status_code == 200
    assert result.headers["content-type"] == "audio/mpeg"
    assert result.headers["cache-control"] == "no-store"
    assert result.content == b"test-mp3"


@pytest.mark.parametrize("code, locale, name, question, reply", [
    ("en", "en-IN", "English", "How do I care for tomato plants?", "Check the soil before watering."),
    ("kn", "kn-IN", "Kannada", "ಟೊಮೇಟೊ ಗಿಡಕ್ಕೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?", "ಮಣ್ಣಿನ ತೇವವನ್ನು ಮೊದಲು ನೋಡಿ."),
    ("te", "te-IN", "Telugu", "టమాటా మొక్కలకు నీరు ఎప్పుడు పెట్టాలి?", "ముందుగా నేల తేమను చూడండి."),
    ("hi", "hi-IN", "Hindi", "टमाटर की सिंचाई कब करूँ?", "पहले मिट्टी की नमी देखें।"),
    ("ta", "ta-IN", "Tamil", "தக்காளிக்கு எப்போது தண்ணீர் விட வேண்டும்?", "முதலில் மண்ணின் ஈரத்தைப் பாருங்கள்."),
    ("mr", "mr-IN", "Marathi", "टोमॅटोला पाणी कधी द्यावे?", "आधी मातीतील ओलावा तपासा."),
    ("as", "as-IN", "Assamese", "নমস্কাৰ", "নমস্কাৰ।"),
    ("bn", "bn-IN", "Bengali", "নমস্কার", "নমস্কার।"),
    ("brx", "brx-IN", "Bodo", "खुलुमबाय", "खुलुमबाय।"),
    ("doi", "doi-IN", "Dogri", "नमस्कार", "नमस्कार।"),
    ("gu", "gu-IN", "Gujarati", "નમસ્તે", "નમસ્તે."),
    ("ks", "ks-IN", "Kashmiri", "آداب", "آداب۔"),
    ("kok", "kok-IN", "Konkani", "नमस्कार", "नमस्कार।"),
    ("mai", "mai-IN", "Maithili", "प्रणाम", "प्रणाम।"),
    ("ml", "ml-IN", "Malayalam", "നമസ്കാരം", "നമസ്കാരം."),
    ("mni", "mni-IN", "Manipuri (Meitei)", "ꯈꯨꯔꯨꯝꯖꯔꯤ", "ꯈꯨꯔꯨꯝꯖꯔꯤ।"),
    ("ne", "ne-IN", "Nepali", "नमस्ते", "नमस्ते।"),
    ("or", "or-IN", "Odia", "ନମସ୍କାର", "ନମସ୍କାର।"),
    ("pa", "pa-IN", "Punjabi", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ।"),
    ("sa", "sa-IN", "Sanskrit", "नमस्ते", "नमस्ते।"),
    ("sat", "sat-IN", "Santali", "ᱡᱚᱦᱟᱨ", "ᱡᱚᱦᱟᱨ।"),
    ("sd", "sd-IN", "Sindhi", "سلام", "سلام۔"),
])
def test_multilingual_chat_and_transcription_routing(monkeypatch, code, locale, name, question, reply):
    import json

    import httpx

    from app.services import ai_assistant, local_speech

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OLLAMA_BASE_URL", raising=False)
    real_client = httpx.AsyncClient
    calls = []

    def provider(request):
        payload = json.loads(request.content)
        calls.append(payload)
        assert payload["contents"][0]["parts"][0]["text"] == question
        prompt = payload["systemInstruction"]["parts"][0]["text"]
        assert "farmers in India" in prompt
        auto = "Detect the language" in prompt
        expected_instruction = f"{locale} for {name}" if auto else f"Respond in {name}"
        assert expected_instruction in prompt
        text = f"{locale}\n{reply}" if auto else reply
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    monkeypatch.setattr(ai_assistant.httpx, "AsyncClient", lambda **kwargs: real_client(
        transport=httpx.MockTransport(provider), **kwargs
    ))

    session_id = f"multilingual-{code}"
    for language in (locale, "auto"):
        result = client.post("/api/ai/chat", json={
            "message": question, "language": language, "session_id": session_id,
        })
        assert result.status_code == 200, result.text
        assert result.json()["reply"] == reply
        assert result.json()["language"] == code
        assert result.json()["speech_code"] == locale
        assert result.json()["provider"] == "Google Gemini"
    assert len(calls) == 2
    history = client.get("/api/ai/history", params={"session_id": session_id}).json()
    assert [(turn["language"], turn["content"]) for turn in history] == [
        (code, question), (code, reply), (code, question), (code, reply),
    ]

    def transcribe(audio, language):
        assert audio == b"sample audio"
        assert language == code
        return question

    monkeypatch.setattr(local_speech, "available", lambda: True)
    monkeypatch.setattr(local_speech, "available_languages", lambda: {code})
    monkeypatch.setattr(local_speech, "transcribe", transcribe)
    result = client.post(
        "/api/ai/transcribe", data={"language": locale},
        files={"audio": ("test.webm", b"sample audio", "audio/webm")},
    )
    assert result.json() == {"transcript": question}


def test_unsupported_language_and_auto_detection_are_reported(monkeypatch):
    from app.services import ai_assistant

    async def unsupported(**kwargs):
        return ai_assistant._provider_reply("UNSUPPORTED", kwargs["language"], "Test provider")

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(ai_assistant, "_call_configured_llm", unsupported)
    assert "ur" not in client.get("/api/ai/languages").json()["languages"]
    for language in ("auto", "fr-FR", "ur-IN"):
        result = client.post("/api/ai/chat", json={
            "language": language, "message": "Comment irriguer le blé?", "session_id": "unsupported",
        })
        assert result.status_code == 422
        assert "supported" in result.json()["detail"]
    assert client.get("/api/ai/history", params={"session_id": "unsupported"}).json() == []
    assert ai_assistant._provider_reply("en-IN", "auto", "Test provider") is None
    assert ai_assistant._provider_reply("English response.", "kn", "Test provider") is None

