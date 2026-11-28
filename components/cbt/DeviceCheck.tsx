"use client";
import { useEffect, useRef } from "react";
import type { Monitor, Status } from "@/lib/proctor";

export function Preview({ monitor, className }: { monitor: Monitor | null; className: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !monitor) return;
    el.appendChild(monitor.video);
    monitor.video.play().catch(() => {});
    return () => { monitor.video.remove(); };
  }, [monitor]);
  return <div ref={box} className={className} />;
}

export function DeviceCheck({ monitor, status, camera, mic, onAllow, busy }:
  { monitor: Monitor | null; status: Status | null; camera: boolean; mic: boolean; onAllow: () => void; busy: boolean }) {
  return <div className="devices">
    <h3>Camera and microphone check</h3>
    {!monitor ? <button type="button" className="btn" disabled={busy} onClick={onAllow}>{busy ? "Starting..." : `Allow ${camera ? "camera" : ""}${camera && mic ? " and " : ""}${mic ? "microphone" : ""}`}</button> : <>
      {camera && <Preview monitor={monitor} className="preview" />}
      {camera && <p className={status?.faces === 1 ? "good" : "bad"}>{!status?.model ? "Preparing face check..." : status.faces === 1 ? "✓ One face detected" : status.faces === 0 ? "✗ Face not found. Sit facing the camera in good light." : status.faces ? "✗ Only the candidate may be in front of the camera." : "Checking..."}</p>}
      {mic && <><p className={status?.mic ? "good" : "bad"}>{status?.mic ? "✓ Microphone working" : "✗ Microphone not working"}</p><div className="meter"><i style={{ width: `${Math.round((status?.level || 0) * 100)}%` }} /></div></>}
    </>}
  </div>;
}
