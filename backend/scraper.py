# ─────────────────────────────────────────────
#  scraper.py  —  all JobSpy interaction here
#  To swap to a different data source later,
#  only this file changes.
# ─────────────────────────────────────────────

import pandas as pd
from typing import List, Dict, Any, Optional
from jobspy import scrape_jobs
from config import settings

from builtin_feed import fetch_builtin_jobs


def _sites_list(sites: Optional[List[str]]) -> List[str]:
    return sites or settings.default_sites


def _linkedin_needs_description(sites: List[str]) -> bool:
    return any("linkedin" in (s or "").lower().replace("-", "_") for s in sites)


def _uses_indeed(sites: List[str]) -> bool:
    return any((s or "").lower().replace("-", "_") == "indeed" for s in sites)


def _filter_external_apply(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df
    if "job_url_direct" not in df.columns:
        return df.iloc[0:0].copy()

    def has_direct(val: Any) -> bool:
        if val is None:
            return False
        try:
            if pd.isna(val):
                return False
        except TypeError:
            pass
        s = str(val).strip()
        return bool(s) and s.lower() not in ("none", "nan")

    mask = df["job_url_direct"].map(has_direct)
    return df[mask].copy()


def _filter_fully_remote(df: pd.DataFrame) -> pd.DataFrame:
    """
    Keep only fully-remote jobs.
    Job boards can mislabel is_remote, so require explicit remote text
    signals and exclude hybrid/on-site terms.
    """
    if df.empty:
        return df
    if "is_remote" in df.columns:
        remote_flag = df["is_remote"].fillna(False).astype(bool)
    else:
        remote_flag = pd.Series([True] * len(df), index=df.index)

    text_cols = [
        c
        for c in ("title", "location", "description", "job_type", "work_from_home_type", "listing_type")
        if c in df.columns
    ]
    if text_cols:
        text_blob = (
            df[text_cols]
            .fillna("")
            .astype(str)
            .agg(" ".join, axis=1)
            .str.lower()
        )
        has_remote_kw = text_blob.str.contains(
            r"\b(?:remote|work[\s-]?from[\s-]?home|wfh|distributed|anywhere)\b",
            regex=True,
        )
        has_non_remote_kw = text_blob.str.contains(
            r"\b(?:hybrid|on[\s-]?site|in[\s-]?office)\b",
            regex=True,
        )
    else:
        has_remote_kw = pd.Series([False] * len(df), index=df.index)
        has_non_remote_kw = pd.Series([False] * len(df), index=df.index)

    keep = remote_flag & has_remote_kw & ~has_non_remote_kw
    return df[keep].copy()


def fetch_jobs(
    query: str,
    sites: Optional[List[str]] = None,
    hours_old: int = settings.default_hours_old,
    results_per_site: int = settings.default_results_per_site,
    country: str = settings.default_country,
    most_recent_only: bool = False,
) -> List[Dict[str, Any]]:
    """
    Scrape jobs from the requested sites and return a clean list of dicts.
    Raises on scraper error — callers should catch.
    """
    site_list = _sites_list(sites)
    li_fetch = settings.external_apply_only and _linkedin_needs_description(site_list)
    includes_indeed = _uses_indeed(site_list)

    df: pd.DataFrame = scrape_jobs(
        site_name=site_list,
        search_term=query,
        # For Indeed remote search, use standard JobSpy remote mode with a
        # Remote location query to align with manual `l=Remote` browser searches.
        location="Remote" if includes_indeed else "United States",
        results_wanted=results_per_site,
        hours_old=hours_old,
        is_remote=True,
        country_indeed=country,
        easy_apply=False,
        linkedin_fetch_description=li_fetch,
        verbose=0,
    )

    if df is None or df.empty:
        return []

    # LinkedIn often lacks job_url_direct in the returned rows, which can
    # collapse results to zero when external-only filtering is enforced.
    # Keep external-only filtering for other boards, but skip it for LinkedIn.
    apply_external_filter = settings.external_apply_only and not _linkedin_needs_description(site_list)
    if apply_external_filter:
        df = _filter_external_apply(df)

    # Keep JobSpy's built-in remote filtering for Indeed and do not apply
    # custom text-based remote filtering on top of it.
    if not includes_indeed:
        df = _filter_fully_remote(df)

    if df.empty:
        return []

    # Keep only the newest posted timestamp across all scraped rows.
    if most_recent_only and "date_posted" in df.columns:
        posted = pd.to_datetime(df["date_posted"], errors="coerce", utc=True)
        newest = posted.max()
        if pd.notna(newest):
            df = df.loc[posted == newest].copy()
        if df.empty:
            return []

    # Ensure newest-first ordering across all sites.
    if "date_posted" in df.columns:
        posted = pd.to_datetime(df["date_posted"], errors="coerce", utc=True)
        df = df.assign(_posted_sort=posted).sort_values(
            by=["_posted_sort", "site"], ascending=[False, True], na_position="last"
        ).drop(columns=["_posted_sort"])

    return _normalise(df)


def _normalise(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Convert DataFrame rows to clean JSON-serialisable dicts."""
    jobs: List[Dict[str, Any]] = []

    for _, row in df.iterrows():
        min_amt = row.get("min_amount")
        max_amt = row.get("max_amount")
        interval = row.get("interval", "")

        salary = _format_salary(min_amt, max_amt, interval)

        listing = str(row.get("job_url", "") or "")
        direct = row.get("job_url_direct")
        has_direct = (
            direct is not None
            and not (isinstance(direct, float) and pd.isna(direct))
            and str(direct).strip()
        )
        apply_url = str(direct).strip() if has_direct else listing

        jobs.append({
            "id":          str(row.get("id", "")),
            "title":       str(row.get("title", "N/A")),
            "company":     str(row.get("company", "N/A")),
            "location":    str(row.get("location", "Remote")),
            "site":        str(row.get("site", "")),
            "job_type":    str(row.get("job_type", "")),
            "salary":      salary,
            "date_posted": str(row.get("date_posted", ""))[:10],
            "job_url":     listing,
            "apply_url":   apply_url,
            "description": str(row.get("description", ""))[:500],  # truncate for WS
            "is_new":      False,   # dedup.py sets this to True for fresh ones
        })

    return jobs


def _format_salary(
    min_amt: Any,
    max_amt: Any,
    interval: str,
) -> str:
    try:
        if pd.notna(min_amt) and pd.notna(max_amt):
            s = f"${int(min_amt):,} – ${int(max_amt):,}"
            return f"{s} / {interval}" if interval else s
        if pd.notna(min_amt):
            return f"${int(min_amt):,}+"
    except (TypeError, ValueError):
        pass
    return ""


def fetch_jobs_unified(
    source: str,
    query: str,
    sites: Optional[List[str]],
    hours_old: int,
    results_per_site: int,
    country: str,
    builtin_remote: str,
    builtin_location: str,
    most_recent_only: bool = False,
) -> List[Dict[str, Any]]:
    """
    source: "jobspy" | "builtin"
    Builtin uses builtin.com search page scraping (see builtin_feed.py), not JobSpy.
    """
    mode = (source or "jobspy").strip().lower()
    if mode == "builtin":
        return fetch_builtin_jobs(
            query,
            limit=results_per_site,
            hours_old=hours_old,
            remote_kind="full_remote",
            location="USA",
        )
    return fetch_jobs(
        query,
        sites,
        hours_old,
        results_per_site,
        country,
        most_recent_only=most_recent_only,
    )
