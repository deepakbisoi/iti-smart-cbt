"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export default function Home() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const router=useRouter();
  async function login(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");
    try { const supabase=createClient(); const {error}=await supabase.auth.signInWithPassword({email,password});
      if(error) throw error; router.push("/dashboard"); router.refresh();
    } catch(err){setError(err instanceof Error?err.message:"Login failed");}
    finally{setBusy(false);}
  }
  return <><header className="top"><div className="brand">ITI SMART CBT</div><span>TURNER EDITION</span></header>
    <main className="wrap"><section className="card" style={{maxWidth:520,margin:"38px auto"}}>
      <span className="tag">PHASE 1 • STUDENT & ADMIN</span><h1>Welcome to ITI SMART CBT</h1>
      <p className="muted">Sign in using the email and password created by your administrator.</p>
      <form onSubmit={login}><label>Email / Student email</label><input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="student@example.com"/>
      <label>Password</label><input className="field" type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter password"/>
      {error&&<p className="error">{error}</p>}<button className="btn" disabled={busy} style={{width:"100%"}}>{busy?"Signing in...":"Login"}</button></form>
      <p className="muted"><small>Accounts are created by the ITI SMART CBT administrator. Public self-registration is disabled.</small></p>
    </section></main></>;
}
