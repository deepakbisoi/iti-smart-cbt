"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { downloadCsv, errorText, fetchAll, when } from "@/lib/util";
import { VIOLATION_TEXT, type ViolationKind } from "@/lib/proctor";

type Attempt = { id: string; exam_id: string; student_id: string; status: string; score: number | null; percentage: number | null; correct_count: number | null; wrong_count: number | null; unanswered_count: number | null; submitted_at: string | null; warnings: number; terminated_reason: string | null };
type Person = { id: string; full_name: string; student_code: string | null; trade: string | null };

function Results() {
  const [attempts, setAttempts] = useState<Attempt[]>([]); const [people, setPeople] = useState<Record<string, Person>>({});
  const [exams, setExams] = useState<{ id: string; title: string }[]>([]); const [exam, setExam] = useState("");
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const s = createClient();
      const [f, e, p, at] = await Promise.all([
        s.rpc("finalize_expired"),
        s.from("exams").select("id,title").eq("kind", "official").order("created_at", { ascending: false }),
        fetchAll<Person>((a, b) => s.from("profiles").select("id,full_name,student_code,trade").order("id").range(a, b)),
        fetchAll<Attempt>((a, b) => s.from("attempts").select("id,exam_id,student_id,status,score,percentage,correct_count,wrong_count,unanswered_count,submitted_at,warnings,terminated_reason").order("started_at", { ascending: false }).order("id").range(a, b)),
      ]);
      if (f.error) throw f.error; if (e.error) throw e.error;
      setAttempts(at);
      setPeople(Object.fromEntries(p.map(x => [x.id, x]))); setExams(e.data || []);
      const official = new Set((e.data || []).map(x => x.id));
      setAttempts(list => list.filter(a => official.has(a.exam_id)));
    } catch (err) { setError(errorText(err)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { setExam(new URLSearchParams(window.location.search).get("exam") || ""); load(); }, [load]);

  async function retake(a: Attempt) {
    if (!confirm(`Delete this attempt of ${people[a.student_id]?.full_name || "the student"} so the exam can be taken again? Give a valid access code afterwards.`)) return;
    const { error } = await createClient().rpc("admin_delete_attempt", { p_attempt_id: a.id });
    if (error) setError(errorText(error)); else load();
  }

  const title = (id: string) => exams.find(x => x.id === id)?.title || "";
  async function log(a: Attempt) {
    const { data, error } = await createClient().from("proctor_events").select("kind,created_at").eq("attempt_id", a.id).order("created_at");
    if (error) setError(errorText(error));
    else alert((data || []).map(x => `${new Date(x.created_at).toLocaleTimeString("en-IN")}  ${VIOLATION_TEXT[x.kind as ViolationKind]}`).join("\n") || "No warnings.");
  }

  const rows = attempts.filter(a => !exam || a.exam_id === exam)
    .sort((a, b) => exam ? Number(b.score ?? -1) - Number(a.score ?? -1) : 0);
  const export_ = () => downloadCsv("results.csv", [
    ["Student ID", "Name", "Exam", "Status", "Correct", "Wrong", "Unanswered", "Score", "Percentage", "Submitted", "Warnings", "Ended by monitoring"],
    ...rows.map(a => [people[a.student_id]?.student_code, people[a.student_id]?.full_name, title(a.exam_id), a.status, a.correct_count, a.wrong_count, a.unanswered_count, a.score, a.percentage, a.submitted_at ? when(a.submitted_at) : "", a.warnings, a.terminated_reason]),
  ]);
  return <>
    <h1>Results</h1><Notice error={error} />
    <section className="card">
      <div className="no-print"><select className="field" value={exam} onChange={e => setExam(e.target.value)}><option value="">All exams</option>{exams.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
        <div className="actions"><button className="btn" disabled={!rows.length} onClick={export_}>Download Excel (CSV)</button><button className="btn secondary" onClick={() => window.print()}>Print</button><button className="btn secondary" onClick={load}>Refresh</button></div></div>
      {exam && <h3>{title(exam)}</h3>}
      <p className="muted">{rows.length} attempt(s)</p>
      <div className="scroll"><table><thead><tr><th>Student</th>{!exam && <th>Exam</th>}<th>Score</th><th>%</th><th>C / W / U</th><th className="no-print"></th></tr></thead>
        <tbody>{rows.map(a => <tr key={a.id}>
          <td>{people[a.student_id]?.full_name || "Unknown"}<br /><small className="muted">{people[a.student_id]?.student_code}</small></td>
          {!exam && <td>{title(a.exam_id)}</td>}
          <td>{a.status === "in_progress" ? "Writing..." : a.score}
            {a.warnings > 0 && <><br /><button className={`link ${a.terminated_reason ? "danger" : ""}`} onClick={() => log(a)}>⚠ {a.warnings}{a.terminated_reason ? " ended" : ""}</button></>}</td><td>{a.percentage ?? "-"}</td>
          <td>{a.status === "in_progress" ? "-" : `${a.correct_count} / ${a.wrong_count} / ${a.unanswered_count}`}</td>
          <td className="no-print"><div className="actions">{a.status !== "in_progress" && <Link className="link" href={`/result/${a.id}`}>View</Link>}<button className="link danger" onClick={() => retake(a)}>Allow retake</button></div></td>
        </tr>)}</tbody></table></div>
      {!loading && !rows.length && <p className="muted">No attempts yet.</p>}
    </section>
  </>;
}
export default function Page() { return <AdminShell><Results /></AdminShell>; }
