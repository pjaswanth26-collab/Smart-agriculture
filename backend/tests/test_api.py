"""Automated FastAPI TestClient verification suite for AgroNexa backend."""

import io
import os
import sys
from pathlib import Path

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
