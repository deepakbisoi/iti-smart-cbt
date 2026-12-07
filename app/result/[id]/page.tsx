"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, Picture, useProfile } from "@/components/ui";
import { errorText, when } from "@/lib/util";
import { VIOLATION_TEXT, type ViolationKind } from "@/lib/proctor";

type Result = { score: number; total_questions: number; correct_count: number; wrong_count: number; unanswered_count: number; percentage: number; status: string; submitted_at: string; terminated_reason: string | null; exam_id: string; student_id: string };
type Review = { sort_order: number; question_text: string; options: Record<string, string>; image_url: string | null; selected_option: string | null; correct_option: string; explanation: string | null; question_or?: string | null; options_or?: Record<string, string> | null; explanation_or?: string | null };

export default function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { profile, error: perr } = useProfile();
  const [r, setR] = useState<Result | null>(null);
  const [exam, setExam] = useState(""); const [student, setStudent] = useState("");
  const [review, setReview] = useState<Review[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!profile) return;
    (async () => {
      try {
        const s = createClient();
        const { data, error } = await s.from("attempts").select("score,total_questions,correct_count,wrong_count,unanswered_count,percentage,status,submitted_at,exam_id,student_id,terminated_reason").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Result not found.");
        if (data.status === "in_progress") { router.replace(profile.role === "admin" ? "/admin/results" : `/exam/${data.exam_id}`); return; }
        const [e, p, v] = await Promise.all([
          s.from("exams").select("title").eq("id", data.exam_id).maybeSingle(),
          s.from("profiles").select("full_name,student_code").eq("id", data.student_id).maybeSingle(),
          s.rpc("get_attempt_review", { p_attempt_id: id }),
        ]);
        if (v.error) throw v.error;
        setExam(e.data?.title || ""); setStudent([p.data?.full_name, p.data?.student_code].filter(Boolean).join(" • "));
        setReview((v.data || []) as Review[]); setR(data);
      } catch (err) { setError(errorText(err)); }
    })();
  }, [id, profile, router]);
  return <>
    <Header title="RESULT" admin={profile?.role === "admin"} />
    <main className="wrap">
      <section className="card">
        <h1>Examination Result</h1><Notice error={perr || error} />
        {!r && !perr && !error && <p className="muted">Loading...</p>}
        {r && <>
          <h3>{exam}</h3><p className="muted">{student} — {when(r.submitted_at)}</p>
          {r.terminated_reason && <p className="error">This examination was ended by monitoring: {VIOLATION_TEXT[r.terminated_reason as ViolationKind]}</p>}
          <div className="stat">{r.percentage ?? 0}%</div>
          <p>Score: <b>{r.score}</b></p>
          <div className="grid"><p>Questions: <b>{r.total_questions}</b></p><p>Correct: <b>{r.correct_count}</b></p><p>Wrong: <b>{r.wrong_count}</b></p><p>Unanswered: <b>{r.unanswered_count}</b></p></div>
        </>}
        <div className="row no-print">
          <button className="btn" onClick={() => router.push(profile?.role === "admin" ? "/admin/results" : "/dashboard")}>Back</button>
          {r && <button className="btn secondary" onClick={() => window.print()}>Print / Save PDF</button>}
        </div>
      </section>
      {review.length > 0 && <section><h2>Answer review</h2>{review.map((q, i) => (
        <article className="card" key={i}>
          <p className="question">{i + 1}. <span className="en">{q.question_text}</span>{q.question_or && <span className="odia">{q.question_or}</span>}</p><Picture src={q.image_url} />
          {Object.entries(q.options).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => (
            <div key={k} className={`option ${k === q.correct_option ? "right" : k === q.selected_option ? "wrong" : ""}`}>
              <b>{k.toUpperCase()}.</b> <span className="en">{v}</span>{q.options_or?.[k] && <span className="odia">{q.options_or[k]}</span>}{k === q.correct_option ? "  ✓ Correct answer" : ""}{k === q.selected_option ? "  (your choice)" : ""}
            </div>
          ))}
          {!q.selected_option && <p className="muted">Not answered</p>}
          {q.explanation && <p className="muted">💡 {q.explanation}{q.explanation_or && <><br />{q.explanation_or}</>}</p>}
        </article>
      ))}</section>}
    </main>
  </>;
}
