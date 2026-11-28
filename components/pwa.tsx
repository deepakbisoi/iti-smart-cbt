"use client";
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void> };

export function ServiceWorker() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}

export function InstallButton() {
  const [ev, setEv] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  if (!ev) return <p className="muted"><small>To install on a phone: open the browser menu ⋮ and choose “Add to Home screen” or “Install app”.</small></p>;
  return <button type="button" className="btn secondary full" onClick={async () => { await ev.prompt(); setEv(null); }}>📲 Install app on this device</button>;
}
