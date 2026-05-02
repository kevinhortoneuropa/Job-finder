// ─────────────────────────────────────────────
//  JobCard.jsx  —  single job listing card
// ─────────────────────────────────────────────

const s = {
  card:    { background: "#1a1a1e", border: "1px solid #2a2a2e", borderRadius: 10,
             padding: "14px 18px", marginBottom: 10, transition: "border-color .2s" },
  cardNew: { borderColor: "#e2ff00" },
  title:   { fontFamily: "'IBM Plex Mono', monospace", fontSize: 15, fontWeight: 500,
             color: "#e2ff00", marginBottom: 4 },
  meta:    { fontSize: 12, color: "#888", marginBottom: 8 },
  tags:    { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  tag:     { background: "#252528", color: "#aaa", fontSize: 11, padding: "2px 8px",
             borderRadius: 4, fontFamily: "'IBM Plex Mono', monospace" },
  tagNew:  { background: "#2e2a00", color: "#e2ff00" },
  tagRemote:{ background: "#1a2e1a", color: "#5dbb63" },
  salary:  { fontSize: 12, color: "#5dbb63", fontFamily: "'IBM Plex Mono', monospace",
             marginBottom: 8 },
  apply:   { display: "inline-block", padding: "4px 14px", border: "1px solid #e2ff00",
             color: "#e2ff00", borderRadius: 4, fontSize: 12, textDecoration: "none",
             fontFamily: "'IBM Plex Mono', monospace", transition: "background .15s" },
  desc:    { fontSize: 12, color: "#666", marginTop: 8, lineHeight: 1.5 },
  header:  { display: "flex", alignItems: "center", gap: 10, marginBottom: 4 },
  logo:    { width: 28, height: 28, objectFit: "contain", borderRadius: 6, background: "#111" },
};

export function JobCard({ job, showDescription = false }) {
  const { title, company, location, site, job_type, salary, date_posted, posted_ago,
          company_logo,
          apply_url, job_url, description, is_new } = job;
  const href = apply_url || job_url;
  const postedLabel = posted_ago || date_posted;

  return (
    <div style={{ ...s.card, ...(is_new ? s.cardNew : {}) }}>
      <div style={s.header}>
        {company_logo && <img src={company_logo} alt={`${company} logo`} style={s.logo} />}
        <div style={s.title}>{title}</div>
      </div>
      <div style={s.meta}>
        {company} &nbsp;·&nbsp; {location} &nbsp;·&nbsp; {postedLabel}
      </div>

      <div style={s.tags}>
        {is_new    && <span style={{ ...s.tag, ...s.tagNew    }}>🆕 NEW</span>}
        <span style={{ ...s.tag, ...s.tagRemote }}>Remote</span>
        {site      && <span style={s.tag}>{site}</span>}
        {job_type  && <span style={s.tag}>{job_type}</span>}
      </div>

      {salary && <div style={s.salary}>💰 {salary}</div>}

      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          style={s.apply}
          onMouseOver={e => e.target.style.background = "rgba(226,255,0,0.1)"}
          onMouseOut={e  => e.target.style.background = "transparent"}
        >
          Apply →
        </a>
      )}

      {showDescription && description && (
        <div style={s.desc}>{description}…</div>
      )}
    </div>
  );
}
