// ─────────────────────────────────────────────
//  api/client.js  —  REST helpers
//  Add new endpoints here as the backend grows.
// ─────────────────────────────────────────────

async function get(path, params = {}) {
  // Same origin as the dev server so Vite can proxy /api → :8000 (avoids broken localhost under VPN).
  const url = new URL(path, window.location.origin);
  Object.entries(params).forEach(([k, v]) =>
    v !== undefined && url.searchParams.set(k, v)
  );
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

export const api = {
  health:     ()       => get("/api/health"),
  sites:      ()       => get("/api/sites"),

  /** One-shot search (no WebSocket) */
  searchJobs: (params) => get("/api/jobs", {
    source:             params.source,
    query:              params.query,
    sites:              params.sites?.join(","),
    hours_old:          params.hours_old,
    most_recent_only:   params.most_recent_only,
    results_per_site:   params.results_per_site,
    builtin_remote:     params.builtin_remote,
    builtin_location:   params.builtin_location,
  }),
  meta: () => get("/api/meta"),
};
