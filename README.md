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
| `GEMINI_API_KEY` | Gemini chat and optional plant-photo vision | Another configured chat provider, limited English local guidance, or local photo screening |
| `OPENAI_API_KEY` | Optional OpenAI chat provider | Another configured chat provider or limited English local guidance |
| `OLLAMA_BASE_URL` | Optional Ollama server, such as `http://localhost:11434` | Skipped |
| `DATA_GOV_API_KEY` | Live AGMARKNET mandi prices | No price records are shown; official portal links remain available |
| `WEATHER_API_KEY` | Not required by the current Open-Meteo weather service | Open-Meteo is used without a key |

Plant disease model weights are optional. Without a compatible trained model, local disease screening can return **Inconclusive** and relies on visible image cues; it must not be presented as a confirmed diagnosis. Do not use synthetic training data as evidence of field accuracy.

### Plant Doctor

Upload or capture up to five JPEG, PNG, or WebP photos of a single plant, each at most 10 MB and 24 megapixels. Plant Doctor validates the decoded image and MIME type, then sends resized photos without camera metadata to the selected image analysis model. Select English, Kannada, Telugu, Hindi, Tamil, or Marathi for the report narrative; fluency depends on the model.

**Automatic image analysis** uses the Google Gen AI SDK when `GEMINI_API_KEY` is configured. Otherwise it uses an explicitly configured local Ollama vision model. You can select **Ollama local image analysis** to keep photos and notes on the computer even when a Gemini key is available. Install an image-capable model such as `ollama pull gemma3:4b` and set `OLLAMA_BASE_URL=http://127.0.0.1:11434` and `OLLAMA_VISION_MODEL=gemma3:4b` in `backend/.env`. Start Ollama, restart the AgroNexa API, and try one clear photo first. Local analysis can take a minute or more. [Ollama vision documentation](https://docs.ollama.com/capabilities/vision).

For Gemini, set `GEMINI_API_KEY` only on the backend. Set `GEMINI_MODEL` for a different image-capable model with structured output; the default is `gemini-3.1-flash-lite`. An existing `PLANT_VISION_MODEL` works when `GEMINI_MODEL` is unset. Service errors appear in the app without saving an analysis report or switching providers. The separate **Local photo quality checks** mode evaluates image quality and leaves identification and causes undetermined. [Gemini model capabilities](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite).

Report sections distinguish visible symptoms from possible diseases, pests, and nutrient stress. Saved reports and follow-ups belong to the signed-in account. Reports can be exported as JSON, and the browser can read a summary aloud where a matching voice is available. Identification certainty is qualitative. Coverage and accuracy for Indian crops, fruit trees and other plants have not been benchmarked, and photo quality checks can reject some usable images. The automated suite sends a real tomato photo in three image formats to a mocked SDK client. For a live check, sign in, upload a clear plant photo using **Gemini image analysis**, and confirm that the report shows a Gemini model and that vision assessed the photo. [Test photo by N3v3rl4nd, public domain](https://commons.wikimedia.org/wiki/File:Leaf-miner-tomato.jpg).

## Data and accounts

### Voice Assistant

Open **AI Assistant** after signing in. Choose English or one of the 21 available Indian languages, including Kannada, Telugu, Hindi, Tamil, and Marathi. Type a question in your script or select **Start listening** and allow microphone access. You can switch languages during the conversation. The assistant saves the preference for your account in this browser and stores successful chat turns on the server.

**Detect typed language automatically** asks the configured chat model to identify the language of the latest typed message and respond in that language. The microphone uses the last explicitly selected language. Use a Gemini, OpenAI, or Ollama model that can answer in the chosen language. If credentials are missing or the provider cannot answer, the assistant explains the issue and keeps the typed question in the composer. English can still return labeled guidance from the local tools.

The microphone uses the browser’s speech service or the server’s local Whisper model. Browser recognition availability depends on the browser and locale. The assistant displays every reply as text and can speak it when a matching browser or system voice is available. If a matching voice cannot play, use the text reply. Use HTTPS or localhost for microphone access. [Browser voice availability](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices).

**Interrupt and ask** stops playback and starts a new question. **Listen again after each spoken reply** starts a new listening turn after successful playback. You can stop the voice session or continue by typing. Browser speech recognition may send audio to the browser’s speech provider. In that mode, AgroNexa receives only the transcript.

Tests cover all 22 language choices, provider response handling, conversation history, and speech routing with test doubles. Real reply quality varies by chat model. Local microphone recording is offered only for language codes present in the installed Whisper model. Other languages can use browser recognition where available. Spoken replies need a matching browser or server voice.

If the browser speech service cannot listen, enable local Whisper transcription. In PowerShell from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-voice.txt
.\.venv\Scripts\python.exe -c 'from faster_whisper.utils import download_model; download_model("base", output_dir="data/voice-whisper")'
```

Restart the API and refresh the assistant. With **Local transcription** selected, allow microphone access, speak, then select **Finish and send**. This mode needs browser support for WebM/Opus recording. Audio goes to your AgroNexa server for transcription and is discarded after processing. The downloaded model runs on the server without a cloud speech key and can miss words, especially with background noise or regional accents.

For a local Kannada demonstration, run `ollama pull gemma3:4b`, start Ollama, and set `OLLAMA_BASE_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL=gemma3:4b` in `backend/.env`. Set `OLLAMA_NUM_GPU=0` if the GPU runner stalls. The first reply may take longer while Ollama loads the model. To enable the optional local Kannada voice, install `requirements-voice.txt` and run the following from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m pip install "torch==2.8.0" --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install "transformers>=4.56,<5"
.\.venv\Scripts\python.exe -c 'from huggingface_hub import snapshot_download; snapshot_download("facebook/mms-tts-kan", local_dir="data/kannada-voice/native", allow_patterns=["*.json","model.safetensors"])'
```

The same speech runtime can also use Telugu, Hindi, and Tamil voices. With those dependencies installed, download their model files from `backend/`:

```powershell
.\.venv\Scripts\python.exe -c 'from huggingface_hub import snapshot_download; voices={"te-IN":"tel","hi-IN":"hin","ta-IN":"tam"}; [snapshot_download("facebook/mms-tts-"+code,local_dir="data/local-voices/"+locale,allow_patterns=["*.json","model.safetensors","README.md"]) for locale,code in voices.items()]'
```

Restart AgroNexa, choose a language in **AI Assistant**, and keep **Voice Reply On**. Use **Read aloud** if the browser blocks automatic playback. These local voice models are licensed for noncommercial use. [Kannada model](https://huggingface.co/facebook/mms-tts-kan), [Telugu model](https://huggingface.co/facebook/mms-tts-tel), [Hindi model](https://huggingface.co/facebook/mms-tts-hin), [Tamil model](https://huggingface.co/facebook/mms-tts-tam).

For a clearer optional online voice in Kannada, Telugu, Hindi, or Tamil, install `requirements-online-voice.txt` in the backend virtual environment, set `ENABLE_ONLINE_VOICES=true` in `backend/.env`, and restart the API. In the assistant, select **Microsoft neural voice (online)** under **Reply voice**. This setting sends the reply text to Microsoft for synthesis and requires an internet connection. The local voice remains the default. [Speech client](https://github.com/rany2/edge-tts).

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

