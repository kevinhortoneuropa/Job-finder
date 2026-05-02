// ─────────────────────────────────────────────
//  ToastStack.jsx  —  in-app toast notifications
//  Rendered at root level so toasts float above everything.
// ─────────────────────────────────────────────

const s = {
  stack: {
    position:      "fixed",
    bottom:        24,
    right:         24,
    display:       "flex",
    flexDirection: "column-reverse",
    gap:           10,
    zIndex:        9999,
    maxWidth:      340,
  },
  toast: {
    background:   "#1a1a1e",
    border:       "1px solid #e2ff00",
    borderRadius: 10,
    padding:      "12px 16px",
    display:      "flex",
    alignItems:   "flex-start",
    gap:          10,
    animation:    "slideIn .2s ease",
    cursor:       "pointer",
  },
  icon: {
    fontSize: 18,
    lineHeight: 1,
    flexShrink: 0,
  },
  body: { flex: 1, minWidth: 0 },
  title: {
    fontFamily:  "'IBM Plex Mono', monospace",
    fontSize:    13,
    fontWeight:  500,
    color:       "#e2ff00",
    marginBottom: 2,
    whiteSpace:  "nowrap",
    overflow:    "hidden",
    textOverflow:"ellipsis",
  },
  sub: {
    fontSize: 11,
    color:    "#888",
    whiteSpace:  "nowrap",
    overflow:    "hidden",
    textOverflow:"ellipsis",
  },
  close: {
    background: "none",
    border:     "none",
    color:      "#555",
    cursor:     "pointer",
    fontSize:   16,
    lineHeight: 1,
    padding:    0,
    flexShrink: 0,
  },
};

const css = `
@keyframes slideIn {
  from { transform: translateX(120%); opacity: 0; }
  to   { transform: translateX(0);    opacity: 1; }
}`;

export function ToastStack({ toasts, onDismiss }) {
  return (
    <>
      <style>{css}</style>
      <div style={s.stack}>
        {toasts.map((t) => (
          <div
            key={t.id}
            style={s.toast}
            onClick={() => onDismiss(t.id)}
            title="Click to dismiss"
          >
            <span style={s.icon}>🆕</span>
            <div style={s.body}>
              <div style={s.title}>{t.title}</div>
              <div style={s.sub}>{t.body}</div>
            </div>
            <button style={s.close} onClick={(e) => { e.stopPropagation(); onDismiss(t.id); }}>
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
