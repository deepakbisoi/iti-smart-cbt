"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, useProfile } from "@/components/ui";
import { errorText } from "@/lib/util";

export default function Account() {
  const { profile, error: perr } = useProfile();
  const [p1, setP1] = useState(""); const [p2, setP2] = useState("");
  const [error, setError] = useState(""); const [ok, setOk] = useState("");
  const router = useRouter();
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    if (p1 !== p2) { setError("The two passwords do not match."); return; }
    const { error } = await createClient().auth.updateUser({ password: p1 });
    if (error) setError(errorText(error)); else { setOk("Password changed."); setP1(""); setP2(""); }
  }
  return <><Header title="ACCOUNT" admin={profile?.role === "admin"} /><main className="wrap narrow"><section className="card">
    <h1>{profile?.full_name || "My account"}</h1><Notice error={perr} />
    <form onSubmit={save}>
      <label>New password</label><input className="field" type="password" minLength={6} required value={p1} onChange={e => setP1(e.target.value)} />
      <label>New password again</label><input className="field" type="password" minLength={6} required value={p2} onChange={e => setP2(e.target.value)} />
      <Notice error={error} ok={ok} />
      <button className="btn">Change password</button>{" "}
      <button type="button" className="btn secondary" onClick={() => router.push("/dashboard")}>Back</button>
    </form>
  </section></main></>;
}
