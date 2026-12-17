"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { errorText, loginEmail } from "@/lib/util";
import { InstallButton } from "@/components/pwa";
import { useTrades } from "@/lib/trades";

export default function Home() {
  const [id, setId] = useState(""); const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [who, setWho] = useState<"student" | "admin">("student");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login"); const [info, setInfo] = useState("");
  const [su, setSu] = useState({ name: "", email: "", password: "", trade: "Turner", year: "1st Year", code: "", phone: "" });
  const [via, setVia] = useState<"email" | "mobile">("email");
  const router = useRouter(); const trades = useTrades();
  const tradeYears = trades.find(t => t.name === su.trade)?.years ?? 2;
  useEffect(() => {
    (async () => {
      try { const { data } = await createClient().auth.getSession(); if (data.session) { let adm = false; try { adm = JSON.parse(sessionStorage.getItem("iti-prof") || "null")?.role === "admin"; } catch { /* ignore */ } router.replace(adm ? "/admin" : "/dashboard"); } }
      catch (e) { setError(errorText(e)); }
    })();
  }, [router]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const sb = createClient();
      const { data: si, error } = await sb.auth.signInWithPassword({ email: loginEmail(id), password });
      if (error) throw error;
      const { data: prof } = await sb.from("profiles").select("id,full_name,role,trade,student_code,is_owner").eq("id", si.user?.id || "").maybeSingle();
      if (prof) { try { sessionStorage.setItem("iti-prof", JSON.stringify(prof)); } catch { /* ignore */ } }
      const isAdmin = prof?.role === "admin";
      if (who === "admin" && !isAdmin) { await createClient().auth.signOut(); throw new Error("This account is not an admin. Choose Student to log in."); }
      if (who === "student" && isAdmin) { await createClient().auth.signOut(); throw new Error("This is an admin account. Choose Admin to log in."); }
      router.replace(isAdmin ? "/admin" : "/dashboard");
    } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  async function signup(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setInfo("");
    try {
      const s = createClient();
      const code = su.code.trim().toUpperCase();
      const { data: college, error: ce } = await s.rpc("institute_by_code", { p_code: code });
      if (ce) throw ce;
      if (!college) throw new Error("This college code is not correct. Ask your instructor for the code.");
      if (su.password.length < 6) throw new Error("Password needs at least 6 characters.");
      if (via === "mobile") {
        const r = await s.rpc("signup_with_phone", { p: { name: su.name, phone: su.phone, password: su.password, trade: su.trade, year: su.year, code } });
        if (r.error) throw r.error;
        const digits = su.phone.replace(/\D/g, "").slice(-10);
        const { error: le } = await s.auth.signInWithPassword({ email: `${digits}@phone.iticbt.local`, password: su.password });
        if (le) throw le;
        router.push("/dashboard"); return;
      }
      const email = su.email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
      const { data, error } = await s.auth.signUp({ email, password: su.password, options: { data: { full_name: su.name.trim(), trade: su.trade, year: su.year, institute_code: code, phone: su.phone } } });
      if (error) throw error;
      if (data.session) { router.push("/dashboard"); return; }
      setInfo("Account created. Open the email we sent you, tap the confirm link, then log in here."); setMode("login"); setBusy(false);
    } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return <>
    <header className="top"><div className="brand">ITI Topper</div><span>TURNER EDITION</span></header>
    <main className="wrap narrow"><section className="card">
      <div className="hero"><img className="herologo" src="/logo.png" alt="ITI Topper" width={260} height={260} /><h1>Welcome to ITI Topper</h1><p className="muted">Practice, mock tests and exams for ITI students</p></div>
      <div className="seg" role="group" aria-label="Login as">
        <button type="button" className="" aria-pressed={who === "student"} onClick={() => { setWho("student"); setError(""); }}>Student</button>
        <button type="button" className="" aria-pressed={who === "admin"} onClick={() => { setWho("admin"); setError(""); }}>Admin</button>
      </div>
      {who === "student" && <div className="seg" role="group" aria-label="Student options">
        <button type="button" className={mode === "login" ? "on" : ""} aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(""); setInfo(""); }}>Log in</button>
        <button type="button" className={mode === "signup" ? "on" : ""} aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setError(""); setInfo(""); }}>Create account</button>
      </div>}
      {who === "student" && mode === "signup" ? <form onSubmit={signup}>
        <p className="muted">Create your own account with your email or mobile number. You need the college code from your instructor.</p>
        <label htmlFor="sn">Full name</label><input id="sn" className="field" required autoComplete="name" value={su.name} onChange={e => setSu({ ...su, name: e.target.value })} />
        <div className="seg" role="group" aria-label="Sign up with">
          <button type="button" className={via === "email" ? "on" : ""} onClick={() => setVia("email")}>Use email</button>
          <button type="button" className={via === "mobile" ? "on" : ""} onClick={() => setVia("mobile")}>Use mobile number</button>
        </div>
        {via === "email"
          ? <><label htmlFor="se">Email (Gmail, Yahoo or any)</label><input id="se" className="field" type="email" required autoCapitalize="none" autoComplete="email" value={su.email} onChange={e => setSu({ ...su, email: e.target.value })} />
              <label htmlFor="sm2">Mobile number (optional)</label><input id="sm2" className="field" type="tel" inputMode="numeric" autoComplete="tel" value={su.phone} onChange={e => setSu({ ...su, phone: e.target.value })} placeholder="10-digit number" /></>
          : <><label htmlFor="sm">Mobile number</label><input id="sm" className="field" type="tel" inputMode="numeric" required pattern="(\+?91[\- ]?)?[6-9][0-9]{9}" autoComplete="tel" value={su.phone} onChange={e => setSu({ ...su, phone: e.target.value })} placeholder="10-digit number" />
              <p className="muted">You will log in with this number and your password.</p></>}
        <label htmlFor="sp">Create a password (at least 6 characters)</label><input id="sp" className="field" type={show ? "text" : "password"} required minLength={6} autoComplete="new-password" value={su.password} onChange={e => setSu({ ...su, password: e.target.value })} />
        <label className="check"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>
        <label htmlFor="st">Trade</label><select id="st" className="field" value={su.trade} onChange={e => setSu({ ...su, trade: e.target.value, year: "1st Year" })}>{trades.map(t => <option key={t.name}>{t.name}</option>)}</select>
        <label htmlFor="sy">Year</label><select id="sy" className="field" value={su.year} onChange={e => setSu({ ...su, year: e.target.value })}><option>1st Year</option>{tradeYears > 1 && <option>2nd Year</option>}</select>
        <label htmlFor="sc">College code</label><input id="sc" className="field" required autoCapitalize="characters" autoComplete="off" value={su.code} onChange={e => setSu({ ...su, code: e.target.value })} placeholder="6 letters or numbers" />
        {error && <p className="error">{error}</p>}
        <button className="btn full" disabled={busy}>{busy ? "Creating..." : "Create account"}</button>
      </form> : <>
      {info && <p className="success" role="status">{info}</p>}
      <p className="muted">{who === "student" ? "Sign in with your Student ID, email or mobile number, and your password." : "Admin sign in for instructors. New admins are added by an existing admin."}</p>
      <form onSubmit={login}>
        <label htmlFor="id">{who === "student" ? "Student ID, email or mobile number" : "Admin ID or email"}</label>
        <input id="id" className="field" required autoCapitalize="none" autoComplete="username" value={id} onChange={e => setId(e.target.value)} placeholder={who === "student" ? "e.g. TUR2601" : "Admin ID or email"} />
        <label htmlFor="pw">Password</label>
        <input id="pw" className="field" type={show ? "text" : "password"} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" />
        <label className="check"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>
        {error && <p className="error">{error}</p>}
        <button className="btn full" disabled={busy}>{busy ? "Signing in..." : "Login"}</button>
      </form>
      </>}
      <p className="muted" style={{ fontSize: 13 }}><a className="link" href="/privacy">Privacy Policy</a> &nbsp;•&nbsp; <a className="link" href="/delete-account">Delete account</a></p>
      <InstallButton />
    </section></main>
  </>;
}
