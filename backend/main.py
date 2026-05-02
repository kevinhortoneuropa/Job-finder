# ─────────────────────────────────────────────
#  main.py  —  FastAPI app + WebSocket endpoint
#  Run:  uvicorn main:app --reload
# ─────────────────────────────────────────────

import asyncio
import json
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import settings
from scraper import fetch_jobs_unified
from scheduler import run_refresh_loop

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)

app = FastAPI(title="Remote Job Finder API")

# ── CORS (allows React dev server on :5173) ──────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── REST endpoints ────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/sites")
async def list_sites():
    """Return the list of supported job boards."""
    return {"sites": settings.supported_sites}


@app.get("/api/meta")
async def api_meta():
    """Docs pointers for builtin (Remotive API) vs JobSpy boards."""
    return {
        "source_modes": ["jobspy", "builtin"],
        "builtin": {
            "provider": "builtin.com",
            "docs": [
                "https://builtin.com/jobs/remote",
            ],
            "note": "Scraped from Built In remote jobs search with USA country filter.",
        },
        "jobspy": {"sites": settings.supported_sites},
    }


@app.get("/api/jobs")
async def search_jobs(
    source: str = "jobspy",
    query: str = settings.default_query,
    sites: str = ",".join(settings.default_sites),    # comma-separated
    hours_old: int = settings.default_hours_old,
    results_per_site: int = settings.default_results_per_site,
    builtin_remote: str = "full_remote",
    builtin_location: str = "USA",
    most_recent_only: bool = False,
):
    """One-shot job search (no WebSocket needed for simple use)."""
    site_list = [s.strip() for s in sites.split(",") if s.strip()]
    jobs = fetch_jobs_unified(
        source,
        query,
        site_list,
        hours_old,
        results_per_site,
        settings.default_country,
        builtin_remote,
        builtin_location,
        most_recent_only,
    )
    return {"jobs": jobs, "count": len(jobs)}


# ── WebSocket endpoint ────────────────────────────────────────

@app.websocket("/ws/jobs")
async def websocket_jobs(websocket: WebSocket):
    """
    Client connects, sends a JSON config message, then receives
    job batches pushed on every refresh interval.

    Expected client message:
    {
      "source":           "jobspy" | "builtin",
      "query":            "data engineer",
      "sites":            ["indeed", "linkedin"],     // jobspy only
      "hours_old":        48,
      "most_recent_only": false,
      "results_per_site": 15,
      "interval":         10,
      "builtin_remote":   "full_remote" | "hybrid" | "on_site",
      "builtin_location": "USA"
    }
    """
    await websocket.accept()
    log.info("WebSocket connected")

    refresh_task: asyncio.Task | None = None

    try:
        while True:
            raw = await websocket.receive_text()
            params = json.loads(raw)
            log.info("Params received: %s", params)

            # Cancel previous loop if client sends new params
            if refresh_task and not refresh_task.done():
                refresh_task.cancel()
                try:
                    await refresh_task
                except asyncio.CancelledError:
                    pass

            # Validate interval bounds
            params["interval"] = max(
                settings.min_refresh_seconds,
                min(params.get("interval", 10), settings.max_refresh_seconds),
            )
            if str(params.get("source", "jobspy")).lower() == "builtin":
                params["sites"] = []
                params["builtin_remote"] = "full_remote"
                params["builtin_location"] = "USA"

            # Kick off background refresh loop for this connection
            refresh_task = asyncio.create_task(
                run_refresh_loop(websocket, params)
            )

    except WebSocketDisconnect:
        log.info("WebSocket disconnected")
    except Exception as exc:
        log.error("WebSocket error: %s", exc)
    finally:
        if refresh_task and not refresh_task.done():
            refresh_task.cancel()


# ── Serve built React frontend in production ──────────────────
# Uncomment after running:  cd frontend && npm run build
# app.mount("/", StaticFiles(directory="../frontend/dist", html=True), name="static")
