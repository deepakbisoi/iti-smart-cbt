"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { errorText, loginEmail } from "@/lib/util";
import { InstallButton } from "@/components/pwa";

export default function Home() {
  const [id, setId] = useState(""); const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [who, setWho] = useState<"student" | "admin">("student");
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
      const { data: u } = await createClient().auth.getUser();
      const { data: prof } = await createClient().from("profiles").select("role").eq("id", u.user?.id || "").maybeSingle();
      const isAdmin = prof?.role === "admin";
      if (who === "admin" && !isAdmin) { await createClient().auth.signOut(); throw new Error("This account is not an admin. Choose Student to log in."); }
      if (who === "student" && isAdmin) { await createClient().auth.signOut(); throw new Error("This is an admin account. Choose Admin to log in."); }
      router.push("/dashboard");
    } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return <>
    <header className="top"><div className="brand">ITI Topper</div><span>TURNER EDITION</span></header>
    <main className="wrap narrow"><section className="card">
      <span className="tag">GOVT. ITI HINJILICUT</span><h1>Welcome to ITI Topper</h1>
      <div className="actions" role="group" aria-label="Login as">
        <button type="button" className={who === "student" ? "btn" : "btn secondary"} aria-pressed={who === "student"} onClick={() => { setWho("student"); setError(""); }}>Student</button>
        <button type="button" className={who === "admin" ? "btn" : "btn secondary"} aria-pressed={who === "admin"} onClick={() => { setWho("admin"); setError(""); }}>Admin</button>
      </div>
      <p className="muted">{who === "student" ? "Sign in with the Student ID and password given by your instructor." : "Admin sign in for instructors. New admins are added by an existing admin."}</p>
      <form onSubmit={login}>
        <label htmlFor="id">{who === "student" ? "Student ID or email" : "Admin ID or email"}</label>
        <input id="id" className="field" required autoCapitalize="none" autoComplete="username" value={id} onChange={e => setId(e.target.value)} placeholder={who === "student" ? "e.g. TUR2601" : "Admin ID or email"} />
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
