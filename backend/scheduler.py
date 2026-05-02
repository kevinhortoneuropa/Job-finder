# ─────────────────────────────────────────────
#  scheduler.py  —  per-connection refresh loop
#  Each WebSocket client gets its own task.
# ─────────────────────────────────────────────

import asyncio
import json
import logging
from typing import Any, Dict

from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect

from config import settings as app_settings
from scraper import fetch_jobs_unified
from dedup import store

log = logging.getLogger(__name__)


async def _send_json(websocket: WebSocket, payload: dict) -> bool:
    """Return False if the client is gone; never raise on a closing socket."""
    try:
        await websocket.send_text(json.dumps(payload))
        return True
    except (WebSocketDisconnect, RuntimeError):
        return False


async def run_refresh_loop(
    websocket: WebSocket,
    params: Dict[str, Any],
) -> None:
    """
    Runs until the WebSocket disconnects.
    1. Fetch jobs with current params.
    2. Filter to new-only via dedup store.
    3. Push results to client.
    4. Sleep for interval, then repeat.
    """
    interval: int = params.get("interval", 10)
    query: str    = params.get("query", "software engineer")
    sites         = params.get("sites", ["indeed", "zip_recruiter"])
    hours_old     = params.get("hours_old", 48)
    results       = params.get("results_per_site", 15)
    source        = params.get("source", "jobspy")
    builtin_remote   = params.get("builtin_remote", "full_remote")
    builtin_location = params.get("builtin_location", "USA")
    most_recent_only = bool(params.get("most_recent_only", False))

    # Fresh search → clear dedup
    store.reset()

    while True:
        try:
            # Scrape in a thread so the event loop can answer WS keepalives (avoids ping timeouts).
            jobs = await asyncio.to_thread(
                fetch_jobs_unified,
                source,
                query,
                sites,
                hours_old,
                results,
                app_settings.default_country,
                builtin_remote,
                builtin_location,
                most_recent_only,
            )

            new_jobs = store.filter_new(jobs)

            payload = {
                "type":       "jobs",
                "jobs":       new_jobs,
                "total_seen": store.size(),
                "query":      query,
            }
            if not await _send_json(websocket, payload):
                break

        except WebSocketDisconnect:
            log.info("Client disconnected during refresh")
            break
        except Exception as exc:
            log.warning("Scrape error: %s", exc)
            if not await _send_json(
                websocket,
                {"type": "error", "message": str(exc)},
            ):
                break

        try:
            await asyncio.sleep(interval)
        except asyncio.CancelledError:
            raise
