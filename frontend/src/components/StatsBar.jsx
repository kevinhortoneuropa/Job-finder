// ─────────────────────────────────────────────
//  StatsBar.jsx  —  top metrics row
// ─────────────────────────────────────────────

const s = {
  bar:    { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 },
  card:   { background: "#1a1a1e", border: "1px solid #2a2a2e", borderRadius: 8,
            padding: "10px 16px", minWidth: 120, flex: "1 1 auto" },
  label:  { fontSize: 11, color: "#888", textTransform: "uppercase",
            letterSpacing: "0.08em", marginBottom: 2 },
  value:  { fontSize: 20, fontWeight: 500, fontFamily: "'IBM Plex Mono', monospace",
            color: "#f0f0f0" },
  accent: { color: "#e2ff00" },
};

export function StatsBar({ total, newCount, withSalary, refreshes, lastUpdate, status }) {
  const statusColor = { live: "#5dbb63", error: "#e24b4a", connecting: "#e2ff00" }[status] ?? "#888";

  return (
    <div style={s.bar}>
      <div style={s.card}>
        <div style={s.label}>Total jobs</div>
        <div style={s.value}>{total}</div>
      </div>
      <div style={s.card}>
        <div style={s.label}>🆕 New this fetch</div>
        <div style={{ ...s.value, ...s.accent }}>{newCount}</div>
      </div>
      <div style={s.card}>
        <div style={s.label}>With salary</div>
        <div style={s.value}>{withSalary}</div>
      </div>
      <div style={s.card}>
        <div style={s.label}>Refreshes</div>
        <div style={s.value}>{refreshes}</div>
      </div>
      <div style={s.card}>
        <div style={s.label}>Last update</div>
        <div style={{ ...s.value, fontSize: 14, paddingTop: 4 }}>{lastUpdate ?? "—"}</div>
      </div>
      <div style={s.card}>
        <div style={s.label}>Status</div>
        <div style={{ ...s.value, fontSize: 13, color: statusColor, paddingTop: 4 }}>
          ● {status}
        </div>
      </div>
    </div>
  );
}
