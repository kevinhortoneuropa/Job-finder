# ─────────────────────────────────────────────
#  dedup.py  —  in-memory deduplication store
#  Swap this class for a Redis/DB backend later
#  without touching anything else.
# ─────────────────────────────────────────────

from collections import OrderedDict
from typing import List, Dict, Any
from config import settings


class DedupStore:
    """
    Tracks seen job URLs so the same listing is never sent twice.
    Uses an OrderedDict as a bounded LRU-style cache so memory
    stays capped at settings.max_seen_urls entries.
    """

    def __init__(self) -> None:
        self._seen: OrderedDict[str, bool] = OrderedDict()

    def filter_new(self, jobs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Return only jobs whose URL hasn't been seen before."""
        new_jobs: List[Dict[str, Any]] = []
        for job in jobs:
            url = job.get("job_url") or job.get("id") or str(job)
            if url not in self._seen:
                self._seen[url] = True
                new_jobs.append({**job, "is_new": True})
                self._evict_if_needed()
            else:
                # Still emit the job but flag it as not new
                # (useful if frontend wants to show full list)
                pass
        return new_jobs

    def reset(self) -> None:
        """Clear all seen URLs (called when user starts a fresh search)."""
        self._seen.clear()

    def size(self) -> int:
        return len(self._seen)

    def _evict_if_needed(self) -> None:
        while len(self._seen) > settings.max_seen_urls:
            self._seen.popitem(last=False)   # remove oldest


# One global store per server process.
# Replace with a per-session instance if you support multiple users.
store = DedupStore()
