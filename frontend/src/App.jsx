// ─────────────────────────────────────────────
//  App.jsx  —  root component, wires everything
// ─────────────────────────────────────────────

import { useState, useCallback, useEffect } from "react";
import { useJobSocket }       from "./hooks/useJobSocket";
import { useNotifications }   from "./hooks/useNotifications";
import { FilterPanel }        from "./components/FilterPanel";
import { JobCard }            from "./components/JobCard";
import { StatsBar }           from "./components/StatsBar";
import { ToastStack }         from "./components/ToastStack";

// ── Default search params ─────────────────────
const DEFAULT_PARAMS = {
  source:            "jobspy", // "jobspy" | "builtin"
  query:             "software engineer",
  sites:             ["indeed", "linkedin"],
  hours_old:         48,
  most_recent_only:  false,
  results_per_site:  15,
  interval:          10,
  live:              false,
  builtin_remote:    "full_remote",
  builtin_location:  "USA",
};

const s = {
  root:    { display: "flex", height: "100vh", overflow: "hidden" },
  main:    { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  header:  { padding: "20px 24px 16px", borderBottom: "1px solid #2a2a2e",
             display: "flex", alignItems: "baseline", gap: 12 },
  h1:      { fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, color: "#e2ff00",
             fontWeight: 500 },
  badge:   { fontSize: 11, padding: "3px 10px", borderRadius: 4,
             fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 },
  content: { flex: 1, overflowY: "auto", padding: "20px 24px" },
  empty:   { textAlign: "center", padding: "80px 0", color: "#444",
             fontFamily: "'IBM Plex Mono', monospace" },
  error:   { background: "#2a1414", border: "1px solid #5a2020", borderRadius: 8,
             padding: "10px 14px", marginBottom: 12, color: "#e24b4a", fontSize: 13 },
  viewRow: { display: "flex", alignItems: "center", gap: 12, marginBottom: 16 },
  viewBtn: { background: "transparent", border: "1px solid #2a2a2e", borderRadius: 6,
             color: "#aaa", padding: "4px 12px", fontSize: 12, cursor: "pointer" },
  viewBtnActive: { borderColor: "#e2ff00", color: "#e2ff00" },
};

export default function App() {
  const [params,       setParams]      = useState(DEFAULT_PARAMS);
  const [activeParams, setActiveParams] = useState(null);   // null = not connected
  const [jobs,         setJobs]         = useState([]);
  const [newCount,     setNewCount]     = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [lastUpdate,   setLastUpdate]   = useState(null);
  const [errorMsg,     setErrorMsg]     = useState(null);
  const [view,         setView]         = useState("cards"); // cards | table

  // ── Notification settings ────────────────────
  const [notifSettings, setNotifSettings] = useState({
    enableOs:    true,
    enableToast: true,
    enableBadge: true,
    enableSound: true,
  });

  const {
    notify, toasts, dismissToast,
    unreadCount, clearBadge,
    permission, requestPermission,
  } = useNotifications(notifSettings);

  // Clear badge when user focuses the tab
  useEffect(() => {
    const onFocus = () => clearBadge();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [clearBadge]);

  // ── WebSocket handler ───────────────────────
  const handleJobs = useCallback((incoming) => {
    let trulyNew = [];
    if (incoming.length) {
      setJobs((prev) => {
        const seen = new Set(
          prev.map((j) => j.id || j.job_url || j.apply_url || `${j.title}|${j.company}`)
        );
        trulyNew = incoming.filter((j) => {
          const key = j.id || j.job_url || j.apply_url || `${j.title}|${j.company}`;
          return !seen.has(key);
        });
        return trulyNew.length ? [...trulyNew, ...prev] : prev;
      });
      // Fire all notification layers only for truly new jobs.
      if (trulyNew.length) notify(trulyNew);
    }
    setNewCount(trulyNew.length);
    setRefreshCount((n) => n + 1);
    setLastUpdate(new Date().toLocaleTimeString());
    setErrorMsg(null);
  }, [notify]);

  const handleError = useCallback((msg) => {
    setErrorMsg(msg);
    setRefreshCount((n) => n + 1);
    setLastUpdate(new Date().toLocaleTimeString());
    setNewCount(0);
  }, []);

  const { status, disconnect } = useJobSocket({
    params: activeParams,
    onJobs:  handleJobs,
    onError: handleError,
  });

  // ── Actions ──────────────────────────────────
  const handleSearch = () => {
    setJobs([]);
    setNewCount(0);
    setRefreshCount(0);
    setLastUpdate(null);
    setErrorMsg(null);
    const nextParams = params.source === "builtin"
      ? {
          ...params,
          sites: [],
          results_per_site: Math.max(25, params.results_per_site || 25),
          builtin_remote: "full_remote",
          builtin_location: "USA",
        }
      : { ...params };
    // Trigger WebSocket reconnect with current params
    setActiveParams(nextParams);
  };

  const handleStop = () => {
    disconnect();
    setActiveParams(null);
  };

  // ── Stats ────────────────────────────────────
  const withSalary = jobs.filter((j) => j.salary).length;

  // ── Badge ─────────────────────────────────────
  const badgeColor = { live: "#5dbb63", connecting: "#e2ff00", error: "#e24b4a" }[status] ?? "#888";
  const badgeBg    = { live: "#1a2e1a", connecting: "#2e2a00", error: "#2a1414"  }[status] ?? "#1a1a1e";

  return (
    <div style={s.root}>
      {/* ── Toasts ── */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* ── Sidebar ── */}
      <FilterPanel
        params={params}
        onChange={setParams}
        onSearch={handleSearch}
        onStop={handleStop}
        isLive={status === "live" || status === "connecting"}
      />

      {/* ── Main ── */}
      <div style={s.main}>
        <header style={s.header}>
          <h1 style={s.h1}>🔍 Remote Job Finder</h1>
          {activeParams && (
            <span style={{ ...s.badge, color: badgeColor, background: badgeBg }}>
              ● {status}
            </span>
          )}
          {unreadCount > 0 && (
            <span style={{ ...s.badge, color: "#0e0e10", background: "#e2ff00", marginLeft: "auto" }}>
              {unreadCount} unread
            </span>
          )}
          {/* Notification toggles */}
          <div style={{ display:"flex", gap:8, marginLeft:"auto", alignItems:"center" }}>
            {permission !== "granted" && (
              <button
                onClick={requestPermission}
                style={{ fontSize:11, padding:"3px 10px", borderRadius:4,
                         background:"transparent", border:"1px solid #e2ff00",
                         color:"#e2ff00", cursor:"pointer" }}
              >
                Enable OS alerts
              </button>
            )}
            {[
              ["🔔", "enableOs",    "OS popup"],
              ["💬", "enableToast", "Toast"],
              ["🔴", "enableBadge", "Badge"],
              ["🔊", "enableSound", "Sound"],
            ].map(([icon, key, label]) => (
              <button
                key={key}
                title={`${notifSettings[key] ? "Disable" : "Enable"} ${label}`}
                onClick={() => setNotifSettings(p => ({ ...p, [key]: !p[key] }))}
                style={{
                  fontSize:11, padding:"3px 8px", borderRadius:4, cursor:"pointer",
                  background: notifSettings[key] ? "#1a2e1a" : "#1a1a1e",
                  border: `1px solid ${notifSettings[key] ? "#5dbb63" : "#2a2a2e"}`,
                  color:  notifSettings[key] ? "#5dbb63" : "#555",
                }}
              >
                {icon}
              </button>
            ))}
          </div>
        </header>

        <div style={s.content}>
          {/* Error */}
          {errorMsg && <div style={s.error}>⚠ {errorMsg}</div>}

          {/* Stats bar */}
          {jobs.length > 0 && (
            <StatsBar
              total={jobs.length}
              newCount={newCount}
              withSalary={withSalary}
              refreshes={refreshCount}
              lastUpdate={lastUpdate}
              status={status}
            />
          )}

          {/* View toggle */}
          {jobs.length > 0 && (
            <div style={s.viewRow}>
              {["cards", "table"].map((v) => (
                <button
                  key={v}
                  style={{ ...s.viewBtn, ...(view === v ? s.viewBtnActive : {}) }}
                  onClick={() => setView(v)}
                >
                  {v === "cards" ? "🃏 Cards" : "📋 Table"}
                </button>
              ))}
              <span style={{ fontSize: 12, color: "#555", marginLeft: "auto" }}>
                {jobs.length} jobs loaded
              </span>
            </div>
          )}

          {/* Job list */}
          {jobs.length === 0 ? (
            <div style={s.empty}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🎯</div>
              <div>Set your query and hit Search</div>
              <div style={{ fontSize: 12, color: "#333", marginTop: 6 }}>
                Enable Live Polling for auto-refresh via WebSocket
              </div>
            </div>
          ) : view === "cards" ? (
            jobs.map((job, i) => <JobCard key={job.job_url || i} job={job} />)
          ) : (
            <TableView jobs={jobs} />
          )}
        </div>
      </div>
    </div>
  );
}

// ── Inline table view (small — extend into its own component later) ──
function TableView({ jobs }) {
  const cols = ["title", "company", "location", "site", "salary", "date_posted"];
  const th = {
    padding: "8px 10px", textAlign: "left", fontSize: 11,
    color: "#888", textTransform: "uppercase", letterSpacing: "0.06em",
    borderBottom: "1px solid #2a2a2e", whiteSpace: "nowrap",
  };
  const td = { padding: "8px 10px", fontSize: 12, borderBottom: "1px solid #1e1e22" };

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>{cols.map((c) => <th key={c} style={th}>{c.replace("_", " ")}</th>)}</tr>
        </thead>
        <tbody>
          {jobs.map((job, i) => (
            <tr key={i} style={{ background: job.is_new ? "#1e1e0a" : "transparent" }}>
              {cols.map((c) => (
                <td key={c} style={{ ...td, color: c === "title" ? "#e2ff00" : "#aaa" }}>
                  {c === "title" && (job.apply_url || job.job_url)
                    ? <a href={job.apply_url || job.job_url} target="_blank" rel="noreferrer"
                         style={{ color: "#e2ff00", textDecoration: "none" }}>{job[c]}</a>
                    : job[c] || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
