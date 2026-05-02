# ─────────────────────────────────────────────
#  config.py  —  all tuneable settings live here
# ─────────────────────────────────────────────

from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # Server
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: List[str] = ["http://localhost:5173", "http://localhost:3000"]

    # Scraping defaults
    default_query: str = "software engineer"
    # ZipRecruiter often returns 403 (Cloudflare) from scrapers; use indeed+linkedin or add proxies.
    default_sites: List[str] = ["indeed", "linkedin"]
    default_results_per_site: int = 15
    default_hours_old: int = 48
    default_country: str = "USA"

    # If True: keep only jobs with an off-site apply URL (job_url_direct). LinkedIn needs extra
    # per-job fetches (linkedin_fetch_description), so runs are slower. Set False in .env to
    # include Easy Apply / on-site listings too.
    external_apply_only: bool = True

    # All supported job boards (extend this list to add new ones)
    supported_sites: List[str] = [
        "indeed",
        "linkedin",
        "zip_recruiter",
        "glassdoor",
        "google",
    ]

    # WebSocket auto-refresh
    min_refresh_seconds: int = 5
    max_refresh_seconds: int = 300
    # Remotive asks not to hit their public API more than ~2×/minute; builtin mode clamps to this.
    builtin_min_refresh_seconds: int = 90

    # Dedup store
    max_seen_urls: int = 50_000     # cap memory usage

    class Config:
        env_file = ".env"           # optional: override via .env file


settings = Settings()
