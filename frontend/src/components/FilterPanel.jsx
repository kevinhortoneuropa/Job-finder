// ─────────────────────────────────────────────
//  FilterPanel.jsx  —  sidebar search controls
//  Add new filter fields here to extend search.
// ─────────────────────────────────────────────

const SITES    = ["indeed", "linkedin", "zip_recruiter", "glassdoor", "google"];
const HOURS    = [
  { label: "Last 24 hours", value: 24  },
  { label: "Last 2 days",   value: 48  },
  { label: "Last 3 days",   value: 72  },
  { label: "Last week",     value: 168 },
];
const INTERVALS = [
  { label: "5 seconds",  value: 5  },
  { label: "10 seconds", value: 10 },
  { label: "30 seconds", value: 30 },
  { label: "1 minute",   value: 60 },
];
const BUILTIN_INTERVALS = [
  { label: "3 minutes", value: 180 },
  { label: "5 minutes", value: 300 },
];
const PRESETS = ["data engineer","QA engineer","AI / ML","backend","frontend","DevOps","full stack"];
const JOBSPY_DEFAULT_SITES = ["indeed", "linkedin"];

const s = {
  panel:   { width: 240, minWidth: 240, padding: "24px 16px", borderRight: "1px solid #2a2a2e",
             overflowY: "auto", display: "flex", flexDirection: "column", gap: 20 },
  label:   { fontSize: 11, color: "#666", textTransform: "uppercase",
             letterSpacing: "0.08em", marginBottom: 6 },
  input:   { width: "100%", background: "#1a1a1e", border: "1px solid #2a2a2e",
             borderRadius: 6, color: "#f0f0f0", padding: "8px 10px", fontSize: 13,
             fontFamily: "'IBM Plex Mono', monospace", outline: "none" },
  radio:   { display: "flex", flexDirection: "column", gap: 6 },
  radioRow:{ display: "flex", alignItems: "center", gap: 8, fontSize: 13,
             color: "#aaa", cursor: "pointer" },
  checkRow:{ display: "flex", alignItems: "center", gap: 8, fontSize: 13,
             color: "#aaa", cursor: "pointer" },
  btn:     { width: "100%", padding: "10px", background: "#e2ff00", color: "#0e0e10",
             border: "none", borderRadius: 6, fontFamily: "'IBM Plex Mono', monospace",
             fontWeight: 500, fontSize: 13, cursor: "pointer" },
  btnStop: { background: "#2a2a2e", color: "#e24b4a" },
  divider: { height: 1, background: "#2a2a2e" },
  preset:  { display: "flex", flexWrap: "wrap", gap: 6 },
  chip:    { background: "#252528", color: "#aaa", border: "none", borderRadius: 4,
             padding: "3px 8px", fontSize: 11, cursor: "pointer",
             fontFamily: "'IBM Plex Mono', monospace" },
  toggle:  { display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "#aaa" },
  slider:  { width: "100%", accentColor: "#e2ff00" },
};

export function FilterPanel({ params, onChange, onSearch, onStop, isLive }) {
  const {
    source,
    query,
    sites,
    hours_old,
    most_recent_only,
    results_per_site,
    interval,
    live,
  } = params;
  const isBuiltin = source === "builtin";
  const intervalOptions = isBuiltin
    ? [...INTERVALS, ...BUILTIN_INTERVALS]
    : INTERVALS;

  const setField = (field) => (e) =>
    onChange({ ...params, [field]: e.target.value });

  const toggleSite = (site) => {
    const next = sites.includes(site)
      ? sites.filter((s) => s !== site)
      : [...sites, site];
    onChange({ ...params, sites: next });
  };

  const applyPreset = (preset) =>
    onChange({ ...params, query: preset });

  return (
    <aside style={s.panel}>
      {/* Data source: JobSpy vs builtin.com scraper */}
      <div>
        <div style={s.label}>Data source</div>
        <div style={s.radio}>
          <label style={s.radioRow}>
            <input
              type="radio"
              name="data_source"
              checked={source === "jobspy"}
              onChange={() => onChange({
                ...params,
                source: "jobspy",
                sites: params.sites?.length ? params.sites : JOBSPY_DEFAULT_SITES,
              })}
            />
            Job boards (JobSpy)
          </label>
          <label style={s.radioRow}>
            <input
              type="radio"
              name="data_source"
              checked={isBuiltin}
              onChange={() => onChange({
                ...params,
                source: "builtin",
                sites: [],
                results_per_site: Math.max(25, params.results_per_site || 25),
                builtin_remote: "full_remote",
                builtin_location: "USA",
              })}
            />
            Built-in (Built In)
          </label>
        </div>
        {isBuiltin && (
          <p style={{ fontSize: 10, color: "#666", lineHeight: 1.45, marginTop: 8 }}>
            Scraped from builtin.com with fixed filters: Remote only + USA only.
            Supports pagination (`page=2`) for more than 25 jobs.
          </p>
        )}
      </div>

      <div style={s.divider} />

      {/* Query */}
      <div>
        <div style={s.label}>Search query</div>
        <input
          style={s.input}
          value={query}
          onChange={setField("query")}
          placeholder={isBuiltin ? "Searches Built In remote jobs (USA)" : '"data", "QA", "AI"…'}
        />
      </div>

      {/* Presets */}
      <div>
        <div style={s.label}>Quick filters</div>
        <div style={s.preset}>
          {PRESETS.map((p) => (
            <button key={p} style={s.chip} onClick={() => applyPreset(p)}>{p}</button>
          ))}
        </div>
      </div>

      <div style={s.divider} />

      {/* Time range */}
      <div>
        <div style={s.label}>Time range</div>
        <div style={s.radio}>
          {HOURS.map(({ label, value }) => (
            <label key={value} style={s.radioRow}>
              <input
                type="radio"
                name="hours"
                checked={hours_old === value}
                onChange={() => onChange({ ...params, hours_old: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {isBuiltin ? (
        <>
          <div>
            <div style={s.label}>Max results: {results_per_site}</div>
            <input
              type="range" min={25} max={200} step={25}
              value={results_per_site} style={s.slider}
              onChange={(e) => onChange({ ...params, results_per_site: +e.target.value })}
            />
          </div>
        </>
      ) : (
        <>
          {/* Job boards */}
          <div>
            <div style={s.label}>Job boards</div>
            {SITES.map((site) => (
              <label key={site} style={{ ...s.checkRow, marginBottom: 6 }}>
                <input
                  type="checkbox"
                  checked={sites.includes(site)}
                  onChange={() => toggleSite(site)}
                />
                {site}
              </label>
            ))}
          </div>

          {/* Results per site */}
          <div>
            <div style={s.label}>Results per site: {results_per_site}</div>
            <input
              type="range" min={5} max={50} step={5}
              value={results_per_site} style={s.slider}
              onChange={(e) => onChange({ ...params, results_per_site: +e.target.value })}
            />
          </div>
        </>
      )}

      <div style={s.divider} />

      {!isBuiltin && (
        <div>
          <div style={s.label}>Sort mode</div>
          <label style={s.checkRow}>
            <input
              type="checkbox"
              checked={!!most_recent_only}
              onChange={(e) => onChange({ ...params, most_recent_only: e.target.checked })}
            />
            Only newest posted jobs
          </label>
        </div>
      )}

      {!isBuiltin && <div style={s.divider} />}

      {/* Auto-refresh */}
      <div>
        <div style={s.label}>Auto refresh</div>
        <label style={{ ...s.toggle, marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={live}
            onChange={(e) => onChange({ ...params, live: e.target.checked })}
          />
          Enable live polling
        </label>

        <div style={s.radio}>
          {intervalOptions.map(({ label, value }) => (
            <label key={value} style={s.radioRow}>
              <input
                type="radio" name="interval"
                disabled={!live}
                checked={interval === value}
                onChange={() => onChange({ ...params, interval: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      <div style={s.divider} />

      {/* Action buttons */}
      <button style={s.btn} onClick={onSearch}>🔍 Search</button>
      {isLive && (
        <button style={{ ...s.btn, ...s.btnStop }} onClick={onStop}>⏹ Stop</button>
      )}
    </aside>
  );
}
