"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { errorText } from "@/lib/util";

type Adm = { id: string; name: string; login: string; me: boolean; college?: string | null; owner?: boolean };
type Col = { id: string; name: string };
const shown = (login: string) => login.replace("@students.iticbt.local", "");

async function api(body: object) {
  const { data, error } = await createClient().rpc("admin_admins", { p: body });
  if (error) throw new Error(error.message);
  return data;
}

function Admins() {
  const [list, setList] = useState<Adm[]>([]);
  const [form, setForm] = useState({ name: "", login: "", password: "", institute_id: "" });
  const [cols, setCols] = useState<Col[]>([]); const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState("");
  const load = useCallback(async () => { try { setList((await api({ action: "list" })) as Adm[]); } catch (e) { setError(errorText(e)); } }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    (async () => {
      try {
        const m = await createClient().rpc("admin_institutes", { p: { action: "mine" } });
        if (m.data?.owner) { setIsOwner(true); const l = await createClient().rpc("admin_institutes", { p: { action: "list" } }); if (l.data) { setCols(l.data as Col[]); setForm(f => ({ ...f, institute_id: (l.data as Col[])[0]?.id || "" })); } }
      } catch { /* college choice stays hidden */ }
    })();
  }, []);

  async function run(body: object, done: string) {
    setBusy(true); setError(""); setOk("");
    try { await api(body); setOk(done); setConfirmId(""); await load(); return true; }
    catch (e) { setError(errorText(e)); return false; }
    finally { setBusy(false); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run({ action: "create", ...form }, `Admin added. Give them the ID “${form.login.trim()}” and the password you typed.`)) setForm(f => ({ ...f, name: "", login: "", password: "" }));
  }
  async function reset(a: Adm) {
    setError(""); setOk("");
    const input = document.getElementById("pw-" + a.id) as HTMLInputElement | null;
    const v = input?.value || "";
    if (v.length < 8) { setError("Type a new password of at least 8 characters in the box first."); return; }
    if (await run({ action: "reset", id: a.id, password: v }, `Password changed for ${a.name}.`) && input) input.value = "";
  }

  return <>
    <h1>Admins</h1>
    <Notice error={error} ok={ok} />
    <section className="card"><h2>Add a new admin</h2>
      <p className="muted">Only an admin can add another admin, and the new admin gets your college. They will see only their own college\u2019s students and exams. Give the new admin the ID and password. They choose “Admin” on the login screen.</p>
      <form onSubmit={add}>
        <label htmlFor="an">Full name</label><input id="an" className="field" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        <label htmlFor="al">Admin ID or email</label><input id="al" className="field" required autoCapitalize="none" value={form.login} onChange={e => setForm({ ...form, login: e.target.value })} placeholder="e.g. sir.sahu or name@gmail.com" />
        {isOwner && cols.length > 1 && <><label htmlFor="ac">College</label><select id="ac" className="field" value={form.institute_id} onChange={e => setForm({ ...form, institute_id: e.target.value })}>{cols.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
        <label htmlFor="ap">Password (at least 8 characters)</label><input id="ap" className="field" required minLength={8} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
        <button className="btn" disabled={busy}>{busy ? "Working..." : "Add admin"}</button>
      </form>
    </section>
    <section className="card"><h2>Current admins ({list.length})</h2>
      {list.map(a => <div key={a.id} className="row" style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10, marginTop: 10 }}>
        <p><b>{a.name}</b>{a.me && " (you)"}<br /><small className="muted">{shown(a.login)}{a.college ? ` • ${a.college}` : ""}{a.owner ? " • main admin" : ""}</small></p>
        <input id={"pw-" + a.id} className="field" placeholder="New password (8+ characters)" />
        <div className="actions">
          <button className="btn secondary" disabled={busy} onClick={() => reset(a)}>Change password</button>
          {!a.me && (confirmId === a.id
            ? <button className="btn danger" disabled={busy} onClick={() => run({ action: "remove", id: a.id }, `${a.name} was removed.`)}>Yes, remove</button>
            : <button className="btn secondary" disabled={busy} onClick={() => setConfirmId(a.id)}>Remove admin</button>)}
        </div>
      </div>)}
    </section>
  </>;
}

export default function Page() { return <AdminShell><Admins /></AdminShell>; }
