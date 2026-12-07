# AgroNexa (SmartAgri): Smart Agriculture Management System

An integrated, full-stack decision-support web platform for farmers and agricultural learners combining farm & seasonal crop management, ML-driven crop recommendation, soil nutrient & fertilizer guidance, leaf disease screening, and weather-aware irrigation scheduling.

> **Mandatory Disclaimer:** *Preliminary decision-support guidance only — validate with local agronomic experts and laboratory soil testing before field application.*

---

## Architecture & Tech Stack

- **Frontend:** React 18 (Vite), Tailwind CSS, Axios, React Router, Lucide Icons
- **Backend:** Python FastAPI, Pydantic v2, Uvicorn ASGI, CORS enabled
- **Database:** SQLite via SQLAlchemy ORM (configurable via `DATABASE_URL` for MySQL migration)
- **Machine Learning:** Scikit-learn, XGBoost, Pandas, NumPy, Pillow, and an optional TensorFlow/Keras MobileNetV2 model (with a deterministic fallback so the API works out of the box)

---

## Project Structure

```text
Smart-agriculture/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, router registration, /api/health
│   │   ├── database.py          # SQLAlchemy engine & session management
│   │   ├── models.py            # Farmer, Farm, Crop, FarmActivity, RecommendationHistory
│   │   ├── schemas.py           # Pydantic request/response schemas
│   │   ├── routers/
│   │   │   ├── farms.py         # Farm & FarmActivity CRUD
│   │   │   ├── crops.py         # Crop CRUD linked to farms
│   │   │   ├── ml_services.py   # Crop recommendation, fertilizer, disease & history
│   │   │   └── weather.py       # OpenWeatherMap integration + mock fallback
│   │   └── ml/
│   │       ├── train_crop_model.py  # Decision Tree / Random Forest / XGBoost training
│   │       ├── crop_predictor.py    # Loads crop_model.pkl or runs deterministic fallback
│   │       ├── disease_detector.py  # MobileNetV2 224x224 wrapper + feature fallback
│   │       └── advisory_engine.py   # NPK/pH fertilizer & irrigation scheduling rules
│   ├── data/                    # Optional Crop_recommendation.csv & .h5 weights
│   ├── tests/
│   │   └── test_api.py          # FastAPI TestClient automated verification suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/          # Navbar, Sidebar, DisclaimerBanner, MetricCards
│   │   ├── pages/               # Dashboard, Farms, Crops, ML & Weather pages
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
└── README.md
```

---

## Quick Start

### 1. Backend Setup & ML Training

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # Windows PowerShell: copy .env.example .env

# Train crop recommendation model (generates synthetic seed data if Crop_recommendation.csv is absent)
python -m app.ml.train_crop_model

# Run automated API tests
pytest -v

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

Interactive API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

For production bundle verification:

```bash
npm run build
```

---

## Optional Dataset, Weights & API Key

1. **Crop Recommendation Dataset:** Place Kaggle's `Crop_recommendation.csv` (`N, P, K, temperature, humidity, ph, rainfall, label`) into `backend/data/` and re-run `python -m app.ml.train_crop_model`.
2. **PlantVillage MobileNetV2 Weights (optional):** Install TensorFlow with `pip install tensorflow`, then place your trained Keras `.h5` model at `backend/data/plant_disease_mobilenetv2.h5` (or configure `DISEASE_WEIGHTS_PATH` in `backend/.env`). Without weights, `disease_detector.py` runs its deterministic 224×224 RGB image-feature fallback without importing TensorFlow.
3. **OpenWeatherMap Live Data:** Set `WEATHER_API_KEY=your_key` in `backend/.env`. When omitted, `/api/weather` serves deterministic mock weather and 3-day forecasts seamlessly.

---

## REST API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Root welcome message & API metadata |
| `GET` | `/api/health` | Database connectivity & ML model readiness |
| `POST` / `GET` / `DELETE` | `/api/farms`, `/api/farms/{id}` | Farm CRUD + `/api/farms/{id}/activities` |
| `POST` / `GET` / `DELETE` | `/api/crops`, `/api/crops/{id}` | Seasonal crop CRUD linked to farms |
| `POST` | `/api/recommend-crop` | ML crop recommendation + logs history |
| `POST` | `/api/fertilizer-guidance` | NPK & pH soil analysis + amendment advice |
| `POST` | `/api/detect-disease` | Multipart leaf image screening (224×224) |
| `GET` | `/api/weather` | Live/mock weather, 3-day outlook & irrigation advice |
| `GET` | `/api/history` | Recent `RecommendationHistory` records |
