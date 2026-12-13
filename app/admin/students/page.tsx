"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { downloadCsv, errorText, fetchAll, parseCsv } from "@/lib/util";

type Student = { id: string; full_name: string; student_code: string | null; trade: string | null; email?: string | null; year?: string | null; phone?: string | null };
type Signup = { id: string; name: string; email: string | null; phone?: string | null; trade: string; year: string; college: string; at: string; new: boolean };
type NewStudent = { name: string; login: string; password: string; trade: string };

async function api(body: object) {
  const { data, error } = await createClient().rpc("admin_students", { p: body });
  if (error) throw new Error(error.message);
  return data as { created: number; failed: string[] };
}

function Students() {
  const [list, setList] = useState<Student[]>([]); const [search, setSearch] = useState("");
  const [form, setForm] = useState<NewStudent>({ name: "", login: "", password: "", trade: "Turner" });
  const [error, setError] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      const s = createClient();
      setList(await fetchAll<Student>((a, b) => s.from("profiles").select("id,full_name,student_code,trade,email,year,phone").eq("role", "student").order("full_name").order("id").range(a, b)));
    } catch (e) { setError(errorText(e)); }
  }, []);
  const [mine, setMine] = useState<{ name: string; code: string } | null>(null); const [signups, setSignups] = useState<Signup[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const s = createClient();
        const m = await s.rpc("admin_institutes", { p: { action: "mine" } }); if (m.data) setMine(m.data);
        const g = await s.rpc("admin_signups", { p: { action: "list" } }); if (g.data) setSignups(g.data as Signup[]);
        if ((g.data as Signup[] | null)?.some(x => x.new)) await s.rpc("admin_signups", { p: { action: "seen" } });
      } catch { /* panel stays empty */ }
    })();
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(students: NewStudent[]) {
    setError(""); setOk("");
    let created = 0; const failed: string[] = [];
    try {
      for (let i = 0; i < students.length; i += 10) {
        setBusy(`Adding ${Math.min(i + 10, students.length)} of ${students.length}...`);
        const r = await api({ action: "create", students: students.slice(i, i + 10) });
        created += r.created; failed.push(...r.failed);
      }
    } catch (e) { failed.push(errorText(e)); }
    setBusy("");
    if (created) { setOk(`${created} student(s) added.`); load(); }
    if (failed.length) setError(failed.slice(0, 15).join(" | "));
    return !failed.length;
  }

  async function importCsv(file?: File) {
    if (!file) return;
    const rows = parseCsv(await file.text()).map(r => ({ name: r.name, login: r.student_id, password: r.password, trade: r.trade || "Turner" }));
    if (!rows.length || rows.some(r => !r.name || !r.login || !r.password)) { setError("Every row needs name, student_id and password. Use the sample file."); return; }
    add(rows);
  }

  async function act(action: "reset" | "delete", s: Student) {
    setError(""); setOk("");
    let password = "";
    if (action === "reset") { password = prompt(`New password for ${s.full_name} (at least 6 characters)`) || ""; if (!password) return; }
    else if (!confirm(`Delete ${s.full_name} and all of this student's results? This cannot be undone.`)) return;
    try { await api({ action, id: s.id, password }); setOk(action === "reset" ? "Password changed." : "Student deleted."); load(); }
    catch (e) { setError(errorText(e)); }
  }

  const field = (label: string, k: keyof NewStudent, hint: string) => <><label>{label}</label><input className="field" required minLength={k === "password" ? 6 : 1} autoCapitalize={k === "name" || k === "trade" ? "words" : "none"} autoComplete="off" placeholder={hint} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></>;
  const filtered = list.filter(s => `${s.full_name} ${s.student_code} ${s.email} ${s.phone}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <h1>Students</h1><Notice error={error} ok={ok} />{busy && <p className="muted">{busy}</p>}
    {mine && <section className="card"><h2>{mine.name}</h2><p>Students can create their own account on the login screen. Tell them this <b>college code</b>:</p><p className="stat" style={{ letterSpacing: ".15em" }}>{mine.code}</p><p className="muted">Only students who use your code join your college. You can also add students yourself below.</p></section>}
    <section className="card"><h2>New sign-ups ({signups.length})</h2>
      {signups.length === 0 ? <p className="muted">No student has created an account by themselves yet.</p> :
        <div className="scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Trade</th><th>Year</th><th>Joined</th></tr></thead><tbody>{signups.map(g => <tr key={g.id}><td>{g.name}{g.new && <b> (new)</b>}</td><td>{g.email || "-"}</td><td>{g.phone || "-"}</td><td>{g.trade}</td><td>{g.year}</td><td>{new Date(g.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td></tr>)}</tbody></table></div>}
      <p className="muted">Passwords are private and cannot be seen by anyone. If a student forgets it, use Reset password below.</p></section>
    <section className="card"><h2>Add one student</h2>
      <form onSubmit={async e => { e.preventDefault(); if (await add([form])) setForm({ ...form, name: "", login: "", password: "" }); }}>
        {field("Full name", "name", "Student name")}{field("Student ID (or email)", "login", "e.g. TUR2601")}{field("Password (at least 6 characters)", "password", "Starting password")}{field("Trade", "trade", "Turner")}
        <button className="btn" disabled={!!busy}>Add student</button>
      </form></section>
    <section className="card"><h2>Add many students</h2><div className="actions">
      <label className="btn secondary">Import CSV<input type="file" hidden accept=".csv,text/csv" disabled={!!busy} onChange={e => { importCsv(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <button className="link" onClick={() => downloadCsv("students-sample.csv", [["name", "student_id", "password", "trade"], ["Sample Student", "TUR2601", "change-me-123", "Turner"]])}>Download sample CSV</button></div></section>
    <section className="card"><h2>All students ({list.length})</h2><input className="field" placeholder="Search name or ID" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="scroll"><table><thead><tr><th>Name</th><th>Student ID / email</th><th>Trade</th><th>Year</th><th></th></tr></thead><tbody>{filtered.map(s => <tr key={s.id}><td>{s.full_name}</td><td>{s.student_code || s.email || (s.phone ? "" : "(email login)")}{s.phone ? `${s.student_code || s.email ? " • " : ""}${s.phone}` : ""}</td><td>{s.trade}</td><td>{s.year || "-"}</td>
        <td><div className="actions"><button className="link" onClick={() => act("reset", s)}>Reset password</button><button className="link danger" onClick={() => act("delete", s)}>Delete</button></div></td></tr>)}</tbody></table></div></section>
  </>;
}
export default function Page() { return <AdminShell><Students /></AdminShell>; }
