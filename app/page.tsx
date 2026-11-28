"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { errorText, loginEmail } from "@/lib/util";
import { InstallButton } from "@/components/pwa";

export default function Home() {
  const [id, setId] = useState(""); const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => {
    (async () => {
      try { const { data } = await createClient().auth.getSession(); if (data.session) router.replace("/dashboard"); }
      catch (e) { setError(errorText(e)); }
    })();
  }, [router]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email: loginEmail(id), password });
      if (error) throw error;
      router.push("/dashboard");
    } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return <>
    <header className="top"><div className="brand">ITI SMART CBT</div><span>TURNER EDITION</span></header>
    <main className="wrap narrow"><section className="card">
      <span className="tag">GOVT. ITI HINJILICUT</span><h1>Welcome to ITI SMART CBT</h1>
      <p className="muted">Sign in with the Student ID (or email) and password given by your instructor.</p>
      <form onSubmit={login}>
        <label htmlFor="id">Student ID or email</label>
        <input id="id" className="field" required autoCapitalize="none" autoComplete="username" value={id} onChange={e => setId(e.target.value)} placeholder="e.g. TUR2601" />
        <label htmlFor="pw">Password</label>
        <input id="pw" className="field" type={show ? "text" : "password"} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" />
        <label className="check"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>
        {error && <p className="error">{error}</p>}
        <button className="btn full" disabled={busy}>{busy ? "Signing in..." : "Login"}</button>
      </form>
      <InstallButton />
    </section></main>
  </>;
}
