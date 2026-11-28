"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice, Picture } from "@/components/ui";
import { errorText } from "@/lib/util";

type Row = { sort_order: number; questions: { question_text: string; options: Record<string, string>; correct_option: string; image_url: string | null } };
type Exam = { title: string; trade: string; year: string; duration_minutes: number; marks_per_question: number };

function Paper() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<Exam | null>(null); const [rows, setRows] = useState<Row[]>([]);
  const [key, setKey] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const s = createClient();
        const e = await s.from("exams").select("title,trade,year,duration_minutes,marks_per_question").eq("id", id).single(); if (e.error) throw e.error;
        const q = await s.from("exam_questions").select("sort_order,questions(question_text,options,correct_option,image_url)").eq("exam_id", id).order("sort_order"); if (q.error) throw q.error;
        setExam(e.data); setRows((q.data || []) as unknown as Row[]);
      } catch (err) { setError(errorText(err)); }
    })();
  }, [id]);
  return <>
    <div className="actions no-print"><button className="btn" onClick={() => window.print()}>Print / Save PDF</button><button className="btn secondary" onClick={() => router.back()}>Back</button>
      <label className="check"><input type="checkbox" checked={key} onChange={e => setKey(e.target.checked)} /> Mark correct answers (answer key)</label></div>
    <Notice error={error} />
    {exam && <div className="paper">
      <h2>GOVERNMENT ITI HINJILICUT</h2><h3>{exam.title}{key ? " — ANSWER KEY" : ""}</h3>
      <div className="meta"><span>Trade: {exam.trade} ({exam.year})</span><span>Time: {exam.duration_minutes} min</span><span>Full marks: {rows.length * exam.marks_per_question}</span></div>
      <p>Name: ______________________ &nbsp; Roll No: ____________</p>
      <ol>{rows.map(r => <li key={r.sort_order}>{r.questions.question_text}<Picture src={r.questions.image_url} />
        <div className="opts">{Object.entries(r.questions.options).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) =>
          <span key={k} style={key && k === r.questions.correct_option.toLowerCase() ? { fontWeight: 800, textDecoration: "underline" } : undefined}>({k.toUpperCase()}) {v}</span>)}</div></li>)}</ol>
    </div>}
  </>;
}
export default function Page() { return <AdminShell><Paper /></AdminShell>; }
