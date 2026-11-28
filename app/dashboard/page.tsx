"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, useProfile } from "@/components/ui";
import { errorText, when } from "@/lib/util";

type Exam = { id: string; title: string; trade: string; year: string; subject: string; duration_minutes: number; total_questions: number; is_published: boolean; kind: string };
type Attempt = { id: string; exam_id: string; status: string; score: number | null; percentage: number | null; submitted_at: string | null };

export default function Dashboard() {
  const { profile, error: perr } = useProfile("student");
  const [exams, setExams] = useState<Exam[]>([]); const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!profile) return;
    (async () => {
      try {
        const s = createClient();
        const f = await s.rpc("finalize_expired"); if (f.error) throw f.error;
        const [e, a] = await Promise.all([
          s.from("exams").select("id,title,trade,year,subject,duration_minutes,total_questions,is_published,kind").order("created_at", { ascending: false }),
          s.from("attempts").select("id,exam_id,status,score,percentage,submitted_at").eq("student_id", profile.id).order("started_at", { ascending: false }),
        ]);
        if (e.error) throw e.error; if (a.error) throw a.error;
        setExams(e.data || []); setAttempts(a.data || []);
      } catch (err) { setError(errorText(err)); }
      finally { setLoading(false); }
    })();
  }, [profile]);

  const tried = new Map(attempts.map(a => [a.exam_id, a]));
  const open = exams.filter(x => tried.get(x.id)?.status === "in_progress" || (x.kind === "official" && x.is_published && !tried.has(x.id)));
  const done = attempts.filter(a => a.status !== "in_progress");
  return <><Header /><main className="wrap">
    <div className="row"><div><h1>Student Dashboard</h1><p>Welcome, <b>{profile?.full_name || "..."}</b> {profile?.student_code && <span className="tag">{profile.student_code}</span>}</p></div>
      <div className="actions"><Link className="btn" href="/practice">📘 Practice tests</Link><Link className="btn secondary" href="/account">Change password</Link></div></div>
    <Notice error={perr || error} />
    <h2>Available examinations</h2>
    <div className="grid">{open.map(x => <article className="card" key={x.id}>
      <span className="tag">{[x.trade, x.year].filter(Boolean).join(" • ") || "Exam"}</span><h3>{x.title}</h3><p className="muted">{x.subject}</p>
      <p>{x.total_questions} questions • {x.duration_minutes} minutes</p>
      <Link className="btn" href={`/exam/${x.id}`}>{tried.has(x.id) ? "Resume exam" : "Open exam"}</Link>
    </article>)}</div>
    {!loading && open.length === 0 && !perr && !error && <p className="muted">No examination is waiting for you.</p>}
    {done.length > 0 && <section className="card"><h2>My results</h2><div className="scroll"><table><thead><tr><th>Exam</th><th>Score</th><th>%</th><th>Date</th><th></th></tr></thead>
      <tbody>{done.map(a => <tr key={a.id}><td>{exams.find(x => x.id === a.exam_id)?.title || "Exam"}</td><td>{a.score ?? "-"}</td><td>{a.percentage ?? "-"}</td><td>{when(a.submitted_at)}</td>
        <td><Link className="link" href={`/result/${a.id}`}>View</Link></td></tr>)}</tbody></table></div></section>}
  </main></>;
}
