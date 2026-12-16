# AgroNexa 3.0 implementation status

This is an implementation status report, not a production-readiness claim. It records the repository audit and the checks run for the current foundation pass.

## Current branch and data safety

- Work is on the existing `agronexa-3.0` development branch, not `main`.
- The repository already had substantial uncommitted 3.0 work when this pass began. Existing farm records are stored in the local SQLite database; implementation changes use additive SQLite column migrations.
- `backend/.env` and local database files are ignored by Git. Do not commit live credentials, personal data, or photographs.

## What is present

- React/Vite pages for dashboard, farms, crops, crop and soil guidance, live weather, voice/text assistant, plant doctor, irrigation, market, schemes, reports, notifications, and settings.
- FastAPI routers for authentication, farm/crop records, weather, AI chat, plant doctor, and agronomy support.
- SQLite SQLAlchemy models, live Open-Meteo access with a timestamped database cache, optional LLM/market credentials, and a local TF-IDF knowledge corpus.
- The feature pages are now connected to the authenticated app router, the theme provider is mounted, API requests carry the stored bearer token, and the weather response schema reflects live or cached results.
- Plant Doctor now uses its full report workflow in the UI, accepts up to five images with crop/symptom context, validates the analysis mode, reports when cloud vision is used or falls back, and sends correct MIME types for PNG/WEBP images.
- Market results identify whether the live provider is configured, live, or unavailable and show the check time. Provider errors do not echo raw exception details. Scheme entries are labeled as a maintained reference with a review-through date, not a live eligibility check.
- AI assistant shows voice input/output capability separately, keeps text chat usable without browser speech APIs, handles speech output failures without leaving the UI in a busy state, and clarifies that the command phrase is not a background wake-word service.
- When local agricultural references match, AI replies return dated source metadata and persist it with account-scoped chat history. Plant Doctor displays its matched references. The knowledge-search API reports the corpus size and latest source date and identifies the corpus as a small local reference library, not a live official database.
- Low-bandwidth support now caches the production app shell/static assets and selected read-only API responses. Private response caches are keyed by account and cleared on logout; cached fallback responses show a global timestamped notice. Writes are not queued offline.
- Replaced the outdated setup/API guide with first-run Windows and macOS/Linux steps, corrected provider and database claims, documented account/offline behavior and limitations, and added GitHub Actions for backend checks and frontend builds. Login reports missing JWT configuration as a service error, and plant image routes cap reads at 10 MB + 1 byte before rejecting oversized uploads.
- Private APIs require bearer authentication and scope personal records to the signed-in user. Farm ownership is checked when attaching crops, soil reports, plant reports, irrigation records, activities, and transactions. Older SQLite databases receive additive `user_id` columns where needed. Legacy unowned records stay unassigned and are not exposed to accounts; assign them only through an explicit, verified migration.

## Important gaps found

- **Authorization and account isolation:** private data endpoints now require a signed bearer token and scope reads and writes to the authenticated account. Farm ownership is checked when attaching crops, soil reports, plant reports, irrigation records, activities, and transactions. Older SQLite databases receive additive `user_id` columns where needed. Legacy unowned records stay unassigned and are not exposed to accounts; assign them only through an explicit, verified migration.
- **Plant analysis is not a validated diagnostic model:** local screening is heuristic. Gemini vision is optional and requires a user-configured API key. There are no benchmarked field-photo model metrics or confidence calibration. The older `/api/detect-disease` endpoint still exists alongside Plant Doctor.
- **AI voice support depends on the browser:** text chat works through configured providers or a local tool-based fallback. Browser speech recognition and speech synthesis support varies by browser and language; there is no wake-word service or independent speech provider.
- **RAG is a small local TF-IDF corpus:** it is not an automated document-ingestion pipeline or a maintained vector database. Source dates and claims need routine verification before being described as current official guidance.
- **Market prices need configuration:** live AGMARKNET access requires `DATA_GOV_API_KEY`; the app correctly returns no invented prices when it is not configured.
- **Weather is live or cached, never simulated:** it needs network access for fresh readings. If no fresh provider response or cached reading exists, the API returns an unavailable error. The weather test now stubs the provider boundary so tests do not depend on internet access.
- No Alembic migration workflow, PostgreSQL driver/configuration verification, CI pipeline, container deployment, or full accessibility/mobile/security test coverage was found in the audited files.

## Checks for this pass

- Frontend production build: passed with Vite.
- Backend tests: 7 passed, including unauthenticated-route and cross-account farm/crop isolation checks. One existing Starlette/httpx deprecation warning remains.
- Python compilation: passed for backend app and tests.
- `git diff --check`: passed; Git printed only line-ending normalization notices.

## Next focused feature

Complete the operational-readiness pass: review environment configuration, deployment instructions, CI/test coverage, and remaining API/security edge cases before calling the project ready to demonstrate or deploy.
