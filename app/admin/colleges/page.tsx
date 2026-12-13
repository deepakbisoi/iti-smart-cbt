"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { errorText } from "@/lib/util";

type Col = { id: string; name: string; code: string; admins: number; students: number };
async function api(body: object) {
  const { data, error } = await createClient().rpc("admin_institutes", { p: body });
  if (error) throw new Error(error.message);
  return data;
}

function Colleges() {
  const [list, setList] = useState<Col[]>([]); const [name, setName] = useState("");
  const [error, setError] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setList((await api({ action: "list" })) as Col[]); } catch (e) { setError(errorText(e)); } }, []);
  useEffect(() => { load(); }, [load]);
  async function run(body: object, done: string) {
    setBusy(true); setError(""); setOk("");
    try { await api(body); setOk(done); await load(); return true; } catch (e) { setError(errorText(e)); return false; } finally { setBusy(false); }
  }
  return <>
    <h1>Colleges</h1><Notice error={error} ok={ok} />
    <section className="card"><h2>Add a college</h2>
      <p className="muted">Each college has its own students, exams and results. Other colleges never see your students, and you can add their admin on the Admins page.</p>
      <form onSubmit={async e => { e.preventDefault(); if (await run({ action: "create", name }, "College added. Now add its admin on the Admins page.")) setName(""); }}>
        <label htmlFor="cn">College name</label><input id="cn" className="field" required minLength={3} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Govt. ITI Berhampur" />
        <button className="btn" disabled={busy}>Add college</button>
      </form></section>
    <section className="card"><h2>All colleges ({list.length})</h2>
      {list.map(c => <div key={c.id} className="row" style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10, marginTop: 10 }}>
        <p><b>{c.name}</b><br /><small className="muted">College code: <b>{c.code}</b> • {c.admins} admin(s) • {c.students} student(s)</small></p>
        <div className="actions">
          <button className="btn secondary" disabled={busy} onClick={() => { const v = prompt("New college name", c.name); if (v) run({ action: "rename", id: c.id, name: v }, "Name changed."); }}>Rename</button>
          <button className="btn secondary" disabled={busy} onClick={() => { if (confirm("Make a new code? The old code stops working for new sign-ups.")) run({ action: "newcode", id: c.id }, "New code made."); }}>New code</button>
        </div>
      </div>)}
    </section>
  </>;
}
export default function Page() { return <AdminShell><Colleges /></AdminShell>; }
