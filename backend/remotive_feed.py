# Remotive public JSON API (no HTML scraping).
# GitHub / docs: https://github.com/remotive-com/remote-jobs-api
# Live endpoint: https://remotive.com/api/remote-jobs
# Terms: link to Remotive listing URL, credit Remotive; do not poll excessively (see config.builtin_min_refresh_seconds).

from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List
from urllib.parse import quote

import requests

log = logging.getLogger(__name__)

REMOTIVE_JOBS_URL = "https://remotive.com/api/remote-jobs"
REMOTIVE_APPLY_URL = "https://remotive.com/job/application/{job_id}"


def _strip_html(html: str, max_len: int) -> str:
    if not html:
        return ""
    text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:max_len]


def _parse_posted(iso: str | None) -> datetime | None:
    if not iso:
        return None
    try:
        s = iso.replace("Z", "+00:00")
        return datetime.fromisoformat(s)
    except ValueError:
        return None


def _within_hours(posted: datetime | None, hours_old: int) -> bool:
    if hours_old <= 0 or posted is None:
        return True
    if posted.tzinfo is None:
        posted = posted.replace(tzinfo=timezone.utc)
    delta = datetime.now(timezone.utc) - posted
    return delta.total_seconds() <= hours_old * 3600


def _location_matches_us_style(candidate_loc: str) -> bool:
    """Strict USA-only filter for Remotive candidate_required_location."""
    if not candidate_loc or not candidate_loc.strip():
        return False
    loc = candidate_loc.lower()
    has_us = (
        "united states" in loc
        or "usa" in loc
        or "u.s." in loc
        or re.search(r"\bus\b", loc) is not None
    )
    if not has_us:
        return False

    # Exclude mixed-region listings; user requested USA-only.
    blocked_regions = (
        "worldwide",
        "world wide",
        "anywhere",
        "global",
        "europe",
        "uk",
        "united kingdom",
        "canada",
        "australia",
        "new zealand",
        "india",
        "asia",
        "apac",
        "emea",
        "latam",
        "latin america",
        "africa",
        "south america",
        "north america",
    )
    return not any(x in loc for x in blocked_regions)


def _remote_kind_matches(title: str, desc: str, kind: str) -> bool:
    text = f"{title}\n{desc}".lower()
    if kind == "full_remote":
        if re.search(r"\bhybrid\b", text):
            return False
        if re.search(r"on[-\s]?site|onsite|in[-\s]?the[-\s]?office", text):
            return False
        return True
    if kind == "hybrid":
        return bool(re.search(r"\bhybrid\b", text))
    if kind == "on_site":
        return bool(re.search(r"on[-\s]?site|onsite|in[-\s]?the[-\s]?office", text))
    return True


def _coerce_apply_target(raw_url: str) -> str:
    """
    Normalize Remotive apply target into a clickable URL.
    - plain email -> mailto:
    - absolute URL stays as-is
    - otherwise return raw value
    """
    u = (raw_url or "").strip()
    if not u:
        return ""
    if re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", u):
        return f"mailto:{quote(u)}"
    if u.startswith("http://") or u.startswith("https://"):
        return u
    return u


def _resolve_remotive_apply_target(job_id: str) -> dict[str, str]:
    """
    Ask Remotive's application endpoint for outgoing/easy-apply target.
    Returns {"outgoing_url": ..., "popup_content": ...}. Empty on failure.
    """
    if not job_id:
        return {"outgoing_url": "", "popup_content": ""}

    payload = {
        "jsonrpc": "2.0",
        "method": "call",
        "params": {"source": "api_builtin_feed"},
        "id": 1,
    }
    try:
        r = requests.post(
            REMOTIVE_APPLY_URL.format(job_id=job_id),
            json=payload,
            timeout=20,
        )
        r.raise_for_status()
        data = r.json()
        result = data.get("result") or {}
        outgoing = _coerce_apply_target(str(result.get("url") or ""))
        popup = str(result.get("popup_content") or "")
        return {"outgoing_url": outgoing, "popup_content": popup}
    except Exception as exc:
        log.debug("Remotive apply endpoint error for %s: %s", job_id, exc)
        return {"outgoing_url": "", "popup_content": ""}


def fetch_remotive_jobs(
    query: str,
    *,
    limit: int,
    hours_old: int,
    remote_kind: str,
    location: str,
) -> List[Dict[str, Any]]:
    """
    Map Remotive API jobs to the same dict shape as JobSpy rows in scraper._normalise.
    """
    requested_location = (location or "USA").strip() or "USA"
    params: dict[str, str | int] = {
        "search": (query or " ").strip() or " ",
        "limit": max(1, min(limit * 4, 500)),
        # Remotive's public docs do not list a location query param, but web UI has
        # location controls. Send both keys as a best-effort server-side hint.
        "location": requested_location,
        "candidate_required_location": requested_location,
    }
    try:
        r = requests.get(REMOTIVE_JOBS_URL, params=params, timeout=45)
        r.raise_for_status()
        data = r.json()
    except Exception as exc:
        log.warning("Remotive API error: %s", exc)
        raise

    jobs_raw = data.get("jobs") or []
    want_us = (location or "USA").strip().upper() in (
        "",
        "USA",
        "US",
        "UNITED STATES",
        "AMERICA",
    )
    kind = (remote_kind or "full_remote").strip().lower()
    if kind not in ("full_remote", "hybrid", "on_site"):
        kind = "full_remote"

    out: List[Dict[str, Any]] = []
    for row in jobs_raw:
        title = str(row.get("title") or "N/A")
        desc_html = str(row.get("description") or "")
        desc_plain = _strip_html(desc_html, 8000)
        if not _remote_kind_matches(title, desc_plain, kind):
            continue

        cand_loc = str(row.get("candidate_required_location") or "")
        if want_us and not _location_matches_us_style(cand_loc):
            continue

        posted = _parse_posted(row.get("publication_date"))
        if not _within_hours(posted, hours_old):
            continue

        listing = str(row.get("url") or "")
        comp = str(row.get("company_name") or "N/A")
        jid = str(row.get("id", ""))
        salary = str(row.get("salary") or "").strip()
        date_s = posted.date().isoformat() if posted else ""
        apply_meta = _resolve_remotive_apply_target(jid)
        outgoing_url = apply_meta.get("outgoing_url") or ""
        popup_content = apply_meta.get("popup_content") or ""
        # For easy-apply style entries, Remotive returns popup_content and the final target in result.url.
        apply_url = outgoing_url or listing

        out.append({
            "id":          f"remotive-{jid}",
            "title":       title,
            "company":     comp,
            "location":    cand_loc or "Remote",
            "site":        "remotive",
            "job_type":    str(row.get("job_type") or ""),
            "salary":      salary,
            "date_posted": date_s,
            "job_url":     listing,
            "apply_url":   apply_url,
            "outgoing_url": outgoing_url,
            "easy_apply_outgoing_url": outgoing_url if popup_content else "",
            "description": desc_plain[:500],
            "is_new":      False,
        })
        if len(out) >= limit:
            break

    return out


def fetch_builtin_jobs(
    query: str,
    *,
    limit: int,
    hours_old: int,
    remote_kind: str,
    location: str,
) -> List[Dict[str, Any]]:
    """Entry point for the curated builtin feed (Remotive)."""
    return fetch_remotive_jobs(
        query,
        limit=limit,
        hours_old=hours_old,
        remote_kind=remote_kind,
        location=location,
    )
