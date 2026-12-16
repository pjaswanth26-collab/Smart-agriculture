# AgroNexa 3.0 — Smart Agriculture

AgroNexa is a student project that combines farm and crop records with agricultural decision-support tools. The website includes crop and soil guidance, weather and irrigation support, plant-photo screening, a text/voice assistant, market-price lookup, government-scheme references, reports, and notifications.

> **Use carefully:** results are preliminary decision-support guidance. Confirm field decisions with a local agronomist and laboratory soil testing. Plant-photo results are not a laboratory diagnosis.

## What runs locally

- **Frontend:** React 18, Vite, Tailwind CSS
- **API:** FastAPI, Python, SQLAlchemy
- **Database:** SQLite by default; user records are stored in `backend/agronexa.db`
- **Weather:** Open-Meteo, which needs no API key; cached readings are labeled and may be stale
- **Optional integrations:** Gemini/OpenAI/Ollama for AI responses and Gemini vision; data.gov.in key for live AGMARKNET prices
- **Offline support:** production app shell and selected read-only results can be cached in the browser. Changes are not saved while offline.

The app can start without optional AI or market API keys. If a provider is not configured or unavailable, the UI explains the fallback or missing data instead of inventing live readings.

## Run on Windows (PowerShell)

You need Python 3.10 or newer and Node.js 18 or newer.

### 1. Set up and start the API

Open PowerShell in the project folder, then run:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `backend/.env` and replace `SECRET_KEY` with a long random value. You can generate one with:

```powershell
py -c "import secrets; print(secrets.token_urlsafe(48))"
```

Copy the generated value into `.env`. Keep `.env` private and do not commit it. Start the API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Using `python -m uvicorn` runs Uvicorn from the project’s virtual environment, even if the `uvicorn` command itself is not on your PowerShell path. Keep this window open.

### 2. Set up and start the website

Open a second PowerShell window in the project folder:

```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), create an account, and sign in. The API’s interactive documentation is at [http://localhost:8000/docs](http://localhost:8000/docs); its health check is [http://localhost:8000/api/health](http://localhost:8000/api/health).

### macOS or Linux

From `backend/`, create and activate a virtual environment with `python3 -m venv .venv` and `source .venv/bin/activate`, install with `pip install -r requirements.txt`, copy `.env.example` to `.env`, set `SECRET_KEY`, and start with `python -m uvicorn app.main:app --reload --port 8000`. In another terminal, run `npm install` and `npm run dev` from `frontend/`.

## Optional services

Configure these in `backend/.env`, then restart the API:

| Variable | Used for | If left blank |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini chat and optional plant-photo vision | Local tool-based response or local photo screening |
| `OPENAI_API_KEY` | Optional OpenAI chat provider | Other configured provider or local response |
| `OLLAMA_BASE_URL` | Optional Ollama server, such as `http://localhost:11434` | Skipped |
| `DATA_GOV_API_KEY` | Live AGMARKNET mandi prices | No price records are shown; official portal links remain available |
| `WEATHER_API_KEY` | Not required by the current Open-Meteo weather service | Open-Meteo is used without a key |

Plant disease model weights are optional. Without a compatible trained model, local disease screening can return **Inconclusive** and relies on visible image cues; it must not be presented as a confirmed diagnosis. Do not use synthetic training data as evidence of field accuracy.

### Plant Doctor

Upload or capture up to five photos of a single plant. Include a whole-plant view and close-ups of symptoms. When `GEMINI_API_KEY` is configured, Gemini receives resized photos without camera metadata and the field notes supplied in the form. Set `PLANT_VISION_MODEL` to override the default model with a compatible image and structured-output model. Local mode checks image quality. Without a usable vision response, the report leaves identification and causes undetermined and offers general next steps. An optional trained leaf classifier can supplement a provider-confirmed leaf assessment.

Report sections distinguish visible symptoms from possible diseases, pests, and nutrient stress. Saved reports and follow-ups belong to the signed-in account. Reports can be exported as JSON, and the browser can read a summary aloud where speech synthesis is available. Identification certainty is qualitative. Coverage and accuracy for Indian crops, fruit trees and other plants have not been benchmarked, and photo quality checks can reject some usable images. The automated suite uses a real tomato photo with a mocked provider transport. It does not measure live Gemini diagnostic accuracy. [Test photo by N3v3rl4nd, public domain](https://commons.wikimedia.org/wiki/File:Leaf-miner-tomato.jpg).

## Data and accounts

### Voice Assistant

Open **AI Assistant** after signing in. Choose a language and select **Start listening**. The browser may ask for microphone permission. Say “How can I prevent pests on my crops?” and watch the transcript. The assistant sends the recognized text to the existing authenticated chat API, displays the reply and reads it using a matching browser or system voice. **Interrupt and ask** stops playback and starts a new question. **Listen again after each spoken reply** starts a new listening turn only after playback finishes. You can stop from the voice panel or continue by typing.

Supported input and output languages depend on the browser’s speech services and installed voices. Try English first, then select Kannada, Telugu, Hindi, or Tamil if supported. The built-in fallback replies in English and is labeled in chat. AgroNexa stores chat text by account and does not receive raw microphone recordings. The browser may send audio to its own speech service. Use HTTPS or localhost for microphone access.

Run `npm test` from `frontend/` for mocked speech API checks. To verify real audio on a device, use a browser with speech recognition, allow the microphone, say the example question, and confirm that the transcript appears and the answer is audible. Repeat with the same device’s supported languages and test denying microphone permission. Automated tests do not verify real audio, device compatibility, or live AI credentials.

If the browser speech service cannot listen, enable local Whisper transcription. In PowerShell from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-voice.txt
.\.venv\Scripts\python.exe -c 'from faster_whisper.utils import download_model; download_model("base", output_dir="data/voice-whisper")'
```

Restart the API and refresh the assistant. With **Local transcription** selected, allow microphone access, speak, then select **Finish and send**. This mode needs browser support for WebM/Opus recording. Audio goes to your AgroNexa server for transcription and is discarded after processing. The downloaded model runs on the server without a cloud speech key and can miss words, especially with background noise or regional accents.

- SQLite database: `backend/agronexa.db` (created when the API starts).
- Back up this file before moving or replacing a local database.
- Farm, crop, report, notification, and chat-history API routes require a signed-in account and are scoped to that account.
- Existing records that have no owner remain unassigned and are not exposed to new accounts.
- The browser stores its session token and selected offline read caches in local storage. Log out on shared computers; logging out clears AgroNexa’s saved API read cache.
- Do not put real credentials, farmer personal data, or private photos into a public repository.

## Verify the project

From the repository root:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
cd ..\frontend
npm run build
```

The GitHub Actions workflow runs backend API checks and builds the frontend on pushes and pull requests.

## Current limitations

- The knowledge library is a small, dated local reference corpus, not a live or automatically updated official database.
- Market prices require a data.gov.in API key. No prices are fabricated when it is absent.
- Voice input/output depends on the browser’s speech APIs and language voices. Text chat remains available when speech is unsupported.
- SQLite additive migrations are provided. PostgreSQL/MySQL operation and production deployment have not been verified.
- This project does not include a Docker deployment. Do not expose a development server directly to the public internet. Production use needs deployment-specific HTTPS, secret management, database migration, backup, and security review.

## Project folders

```text
backend/    FastAPI app, SQLAlchemy models, services, and API checks
frontend/   React/Vite website and offline shell
README.md   Setup and usage guide
```
