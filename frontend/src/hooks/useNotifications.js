// ─────────────────────────────────────────────────────────────
//  useNotifications.js  —  4-layer notification system
//
//  Layer 1: OS popup  (Notification API — works when tab is hidden)
//  Layer 2: In-app toast  (React state — works when tab is active)
//  Layer 3: Tab title badge  (document.title — works when tab is hidden)
//  Layer 4: Sound alert  (AudioContext — works when tab is active)
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback, useRef } from "react";

const ORIGINAL_TITLE = document.title;

// ── Layer 4: tiny beep via Web Audio API ──────────────────────
function playBeep({ frequency = 880, duration = 0.12, volume = 0.3 } = {}) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = frequency;
    osc.type = "sine";
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
    osc.onended = () => ctx.close();
  } catch {
    // AudioContext blocked (no user interaction yet) — silently skip
  }
}

// ── Layer 3: tab title badge ──────────────────────────────────
function setTabBadge(count) {
  document.title = count > 0 ? `(${count}) ${ORIGINAL_TITLE}` : ORIGINAL_TITLE;
}

// ── Layer 1: request OS notification permission ───────────────
async function requestPermission() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return Notification.requestPermission();
}

function sendOsNotification(title, body, icon = "/favicon.ico") {
  if (Notification.permission !== "granted") return;
  const n = new Notification(title, { body, icon, silent: true });
  // Auto-close after 6 seconds
  setTimeout(() => n.close(), 6000);
  // Click on OS popup → focus the tab
  n.onclick = () => {
    window.focus();
    n.close();
  };
}

// ─────────────────────────────────────────────────────────────
//  Main hook
// ─────────────────────────────────────────────────────────────

export function useNotifications({
  enableOs    = true,
  enableToast = true,
  enableBadge = true,
  enableSound = true,
  soundFreq   = 880,
} = {}) {
  const [toasts, setToasts]           = useState([]);   // [{id, title, body}]
  const [permission, setPermission]   = useState(Notification.permission ?? "default");
  const [unreadCount, setUnreadCount] = useState(0);
  const toastTimers = useRef({});

  // ── Ask for OS permission on mount ──────────────────────────
  useEffect(() => {
    if (enableOs) {
      requestPermission().then(setPermission);
    }
    return () => {
      // Clean up tab title on unmount
      document.title = ORIGINAL_TITLE;
    };
  }, [enableOs]);

  // ── Dismiss a single toast ───────────────────────────────────
  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    clearTimeout(toastTimers.current[id]);
  }, []);

  // ── Main trigger — call this when new jobs arrive ────────────
  const notify = useCallback(
    (jobs = []) => {
      if (!jobs.length) return;
      const count = jobs.length;
      const first = jobs[0];
      const title = count === 1
        ? `New job: ${first.title}`
        : `${count} new jobs found`;
      const body = count === 1
        ? `${first.company} · ${first.location}`
        : `${first.title} at ${first.company} + ${count - 1} more`;

      // Layer 1 — OS popup (fires even when tab is hidden)
      if (enableOs) sendOsNotification(title, body);

      // Layer 2 — in-app toast (visible while tab is open)
      if (enableToast) {
        const id = Date.now();
        setToasts((prev) => [{ id, title, body, jobs }, ...prev].slice(0, 5));
        // Auto-dismiss after 5 seconds
        toastTimers.current[id] = setTimeout(() => dismissToast(id), 5000);
      }

      // Layer 3 — tab title badge
      if (enableBadge) {
        setUnreadCount((n) => {
          const next = n + count;
          setTabBadge(next);
          return next;
        });
      }

      // Layer 4 — sound
      if (enableSound) playBeep({ frequency: soundFreq });
    },
    [enableOs, enableToast, enableBadge, enableSound, soundFreq, dismissToast]
  );

  // ── Clear badge when user returns to tab ────────────────────
  const clearBadge = useCallback(() => {
    setUnreadCount(0);
    setTabBadge(0);
  }, []);

  return {
    notify,
    toasts,
    dismissToast,
    unreadCount,
    clearBadge,
    permission,
    requestPermission: () => requestPermission().then(setPermission),
  };
}
