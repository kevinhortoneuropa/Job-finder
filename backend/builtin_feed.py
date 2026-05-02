from __future__ import annotations

import math
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

BUILTIN_REMOTE_JOBS_URL = "https://builtin.com/jobs/remote"
log = logging.getLogger(__name__)


def _days_since_updated(hours_old: int) -> int:
    if hours_old <= 0:
        return 30
    return max(1, math.ceil(hours_old / 24))


def _parse_relative_posted(raw: str) -> str:
    """
    Convert strings like "10 Hours Ago", "3 Days Ago" to YYYY-MM-DD.
    Returns empty string when parsing fails.
    """
    text = (raw or "").strip().lower()
    now = datetime.now(timezone.utc)
    try:
        if "hour" in text:
            n = int(text.split()[0])
            return (now - timedelta(hours=n)).date().isoformat()
        if "day" in text:
            n = int(text.split()[0])
            return (now - timedelta(days=n)).date().isoformat()
    except Exception:
        pass
    return ""


def _normalize_posted_label(raw: str) -> str:
    text = " ".join((raw or "").split())
    for token in (" Saved", " Save", " New"):
        if text.endswith(token):
            text = text[: -len(token)].strip()
    # Keep only the leading relative-time phrase.
    for marker in ("Hours Ago", "Hour Ago", "Days Ago", "Day Ago", "Yesterday", "Today"):
        i = text.find(marker)
        if i >= 0:
            return text[: i + len(marker)].strip()
    return text


def _extract_from_card(card: Any) -> Dict[str, str]:
    title_a = card.select_one("a[data-id='job-card-title']")
    company_a = card.select_one("a[data-id='company-title']")
    posted_badge = card.select_one("span.fa-clock, span.bg-gray-01")
    salary_nodes = card.select("i.fa-sack-dollar + span, i.fa-regular.fa-sack-dollar + span")
    location_node = card.select_one("[aria-label='Job locations']")
    company_img = card.select_one("img[data-id='company-img']")

    title = title_a.get_text(" ", strip=True) if title_a else "N/A"
    company = company_a.get_text(" ", strip=True) if company_a else "N/A"
    rel = title_a.get("href", "") if title_a else ""
    job_url = urljoin("https://builtin.com", rel)

    posted_raw = ""
    if posted_badge and posted_badge.parent:
        posted_raw = _normalize_posted_label(posted_badge.parent.get_text(" ", strip=True))
    date_posted = _parse_relative_posted(posted_raw)

    salary = ""
    for n in salary_nodes:
        t = n.get_text(" ", strip=True)
        if "$" in t:
            salary = t
            break

    location = location_node.get_text(" ", strip=True) if location_node else "USA"
    if "location" in location.lower() and location.strip().startswith(("1 ", "2 ", "3 ", "4 ", "5 ")):
        location = "USA"

    # Description snippet appears in expanded block in page HTML.
    desc = ""
    for p in card.select("p"):
        txt = p.get_text(" ", strip=True)
        if len(txt) > 40:
            desc = txt
            break

    return {
        "title": title,
        "company": company,
        "job_url": job_url,
        "date_posted": date_posted,
        "posted_ago": posted_raw,
        "salary": salary,
        "location": location or "USA",
        "description": (desc or "")[:500],
        "company_logo": (company_img.get("src", "") if company_img else ""),
    }


def fetch_builtin_jobs(
    query: str,
    *,
    limit: int,
    hours_old: int,
    remote_kind: str,
    location: str,
) -> List[Dict[str, Any]]:
    """
    Builtin provider = builtin.com remote jobs search page.
    Enforces country=USA in request and keeps results in the shared job shape.
    """
    base_params = {
        "search": (query or "").strip(),
        "daysSinceUpdated": _days_since_updated(hours_old),
        "city": "",
        "state": "",
        "country": "USA",
        "allLocations": "true",
    }
    headers = {"User-Agent": "Mozilla/5.0"}
    out: List[Dict[str, Any]] = []
    seen_ids: set[str] = set()
    max_pages = max(1, math.ceil(max(limit, 1) / 25))

    for page in range(1, max_pages + 1):
        params = dict(base_params)
        params["page"] = page
        try:
            # Keep page requests short enough for live refresh loops.
            r = requests.get(
                BUILTIN_REMOTE_JOBS_URL,
                params=params,
                headers=headers,
                timeout=(10, 18),
            )
            r.raise_for_status()
        except requests.Timeout as exc:
            log.warning("builtin.com page %s timed out: %s", page, exc)
            break
        except requests.RequestException as exc:
            # If we already have some pages, return partial results rather than failing hard.
            if out:
                log.warning("builtin.com page %s failed, returning partial results: %s", page, exc)
                break
            raise

        soup = BeautifulSoup(r.text, "html.parser")
        cards = soup.select("div[data-id='job-card']")
        if not cards:
            break

        added_this_page = 0
        for card in cards:
            fields = _extract_from_card(card)
            if not fields["job_url"]:
                continue
            job_id = f"builtin-{fields['job_url'].rsplit('/', 1)[-1]}"
            if job_id in seen_ids:
                continue
            seen_ids.add(job_id)
            added_this_page += 1
            out.append({
                "id": job_id,
                "title": fields["title"],
                "company": fields["company"],
                "location": "USA",
                "site": "builtin",
                "job_type": "remote",
                "salary": fields["salary"],
                "date_posted": fields["date_posted"] or fields["posted_ago"],
                "posted_ago": fields["posted_ago"],
                "job_url": fields["job_url"],
                "apply_url": fields["job_url"],
                "description": fields["description"],
                "company_logo": fields["company_logo"],
                "is_new": False,
            })
            if len(out) >= limit:
                break

        if len(out) >= limit:
            break
        if added_this_page == 0:
            break

    return out
