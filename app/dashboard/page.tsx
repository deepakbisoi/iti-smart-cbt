"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, useProfile } from "@/components/ui";
import { errorText, when } from "@/lib/util";

type Exam = { id: string; title: string; trade: string; year: string; subject: string; duration_minutes: number; total_questions: number; is_published: boolean; kind: string };
type Attempt = { id: string; exam_id: string; status: string; score: number | null; percentage: number | null; submitted_at: string | null };

export default function Dashboard() {
  const { profile, error: perr } = useProfile("student");
  const [exams, setExams] = useState<Exam[]>([]); const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  const router = useRouter(); const [code, setCode] = useState(""); const [cbusy, setCbusy] = useState(false); const [cerr, setCerr] = useState("");
  async function findExam(e: React.FormEvent) {
    e.preventDefault(); setCbusy(true); setCerr("");
    const { data, error } = await createClient().rpc("exam_by_code", { p_code: code });
    if (error) { setCerr(errorText(error)); setCbusy(false); return; }
    try { sessionStorage.setItem(`cbt-code-${data}`, code.trim().toUpperCase()); } catch { /* ignore */ }
    router.push(`/exam/${data}`);
  }
  useEffect(() => {
    if (!profile) return;
    (async () => {
      try {
        const s = createClient();
        const [f, e, a] = await Promise.all([
          s.rpc("finalize_expired"),
          s.from("exams").select("id,title,trade,year,subject,duration_minutes,total_questions,is_published,kind").order("created_at", { ascending: false }),
          s.from("attempts").select("id,exam_id,status,score,percentage,submitted_at").eq("student_id", profile.id).order("started_at", { ascending: false }),
        ]);
        if (f.error) throw f.error; if (e.error) throw e.error; if (a.error) throw a.error;
        setExams(e.data || []); setAttempts(a.data || []);
      } catch (err) { setError(errorText(err)); }
      finally { setLoading(false); }
    })();
  }, [profile]);

  const tried = new Map(attempts.map(a => [a.exam_id, a]));
  const open = exams.filter(x => tried.get(x.id)?.status === "in_progress" || false);
  const done = attempts.filter(a => a.status !== "in_progress");
  return <><Header /><main className="wrap">
    <section className="welcome"><div><h1>Hello, {profile?.full_name?.split(" ")[0] || "..."} 👋</h1><p>Ready to practise today? Every test makes you stronger.</p></div>
      <div className="actions"><Link className="btn" href="/practice">📘 Practice tests</Link><Link className="btn secondary" href="/account">Change password</Link></div></section>
    <div className="minis"><div><b>{done.length}</b><span>Tests taken</span></div><div><b>{done.length ? Math.round(done.reduce((t, a) => t + Number(a.percentage || 0), 0) / done.length) + "%" : "-"}</b><span>Average score</span></div><div><b>{done.length ? Math.round(Math.max(...done.map(a => Number(a.percentage || 0)))) + "%" : "-"}</b><span>Best score</span></div></div>
    <Notice error={perr || error} />
    <section className="card"><h2>Take an examination</h2><p className="muted">Your instructor gives you an examination code. Type it here to open your examination.</p>
      <form onSubmit={findExam} className="actions"><input id="examcode" className="field" style={{ maxWidth: 280 }} value={code} autoCapitalize="characters" autoComplete="off" placeholder="Examination code" onChange={e => setCode(e.target.value.toUpperCase())} />
        <button className="btn" disabled={cbusy || code.trim().length < 4}>{cbusy ? "Checking..." : "Open examination"}</button></form>
      <Notice error={cerr} /></section>
    {open.length > 0 && <h2>Examinations in progress</h2>}
    <div className="grid">{open.map(x => <article className="card" key={x.id}>
      <span className="tag">{[x.trade, x.year].filter(Boolean).join(" • ") || "Exam"}</span><h3>{x.title}</h3><p className="muted">{x.subject}</p>
      <p>{x.total_questions} questions • {x.duration_minutes} minutes</p>
      <Link className="btn" href={`/exam/${x.id}`}>{tried.has(x.id) ? "Resume exam" : "Open exam"}</Link>
    </article>)}</div>
    {!loading && open.length === 0 && !perr && !error && <div className="empty">Have an examination code? Type it in the box above.<br />Or tap <b>Practice tests</b> to start practising.</div>}
    {done.length > 0 && <section className="card"><h2>My results</h2><div className="scroll"><table><thead><tr><th>Exam</th><th>Score</th><th>%</th><th>Date</th><th></th></tr></thead>
      <tbody>{done.map(a => <tr key={a.id}><td>{exams.find(x => x.id === a.exam_id)?.title || "Exam"}</td><td>{a.score ?? "-"}</td><td>{a.percentage ?? "-"}</td><td>{when(a.submitted_at)}</td>
        <td><Link className="link" href={`/result/${a.id}`}>View</Link></td></tr>)}</tbody></table></div></section>}
  </main></>;
}
