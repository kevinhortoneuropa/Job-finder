// ─────────────────────────────────────────────
//  useJobSocket.js  —  WebSocket connection hook
//  Re-use this anywhere you need live job data.
// ─────────────────────────────────────────────

import { useEffect, useRef, useCallback, useState } from "react";

function wsJobsUrl() {
  // In Vite dev, connect directly to backend WS to avoid noisy proxy
  // ECONNRESET/EPIPE logs when sockets are closed during refresh/reconnect.
  if (import.meta.env.DEV) {
    const backend = (import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
    const wsBase = backend.startsWith("https://")
      ? backend.replace("https://", "wss://")
      : backend.replace("http://", "ws://");
    return `${wsBase}/ws/jobs`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/jobs`;
}

/**
 * @param {object|null} params  — pass null to stay disconnected
 * @param {function}    onJobs  — called with new job array on each push
 * @param {function}    onError — called with error message string
 */
export function useJobSocket({ params, onJobs, onError }) {
  const wsRef        = useRef(null);
  const [status, setStatus] = useState("idle"); // idle | connecting | live | error | closed

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setStatus("closed");
  }, []);

  // Full reload / tab close skips React effect cleanup; close WS first so Vite’s proxy
  // does not log ECONNABORTED when the browser aborts the socket.
  useEffect(() => {
    const onPageHide = () => {
      const w = wsRef.current;
      if (w && w.readyState === WebSocket.OPEN) {
        w.close(1000, "page leave");
        wsRef.current = null;
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  useEffect(() => {
    if (!params) {
      disconnect();
      return;
    }

    // Close existing connection before opening a new one
    if (wsRef.current) wsRef.current.close();

    setStatus("connecting");
    const ws = new WebSocket(wsJobsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("live");
      ws.send(JSON.stringify(params));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "jobs") {
          onJobs?.(data.jobs, data.total_seen);
        } else if (data.type === "error") {
          onError?.(data.message);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      setStatus("error");
      onError?.("WebSocket connection failed");
    };

    ws.onclose = () => setStatus("closed");

    return () => {
      if (wsRef.current === ws) wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close(1000, "unmount or params change");
      }
    };
  }, [params]);   // reconnect whenever params change

  return { status, disconnect };
}
