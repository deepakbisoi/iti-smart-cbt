"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { useTrades } from "@/lib/trades";
import { errorText } from "@/lib/util";

type Exam = { id: string; title: string; trade: string; year: string; subject: string; is_published: boolean; total_questions: number; duration_minutes: number };

function Exams() {
  const [exams, setExams] = useState<Exam[] | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const router = useRouter(); const trades = useTrades(); const [trade, setTrade] = useState("Turner");
  useEffect(() => {
    createClient().from("exams").select("id,title,trade,year,subject,is_published,total_questions,duration_minutes").eq("kind", "official").order("created_at", { ascending: false })
      .then(({ data, error }) => { if (error) setError(errorText(error)); setExams(data || []); });
  }, []);
  async function create() {
    setBusy(true); setError("");
    const month = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });
    const { data, error } = await createClient().from("exams").insert({
      title: `${trade} Monthly Test - ${month}`, trade, year: exams?.[0]?.year || "1st Year", subject: "Monthly Test",
      duration_minutes: 60, marks_per_question: 1, negative_marks: 0, is_published: false,
      proctor_camera: true, proctor_mic: true, max_warnings: 3,
    }).select("id").single();
    if (error) { setError(errorText(error)); setBusy(false); } else router.push(`/admin/exams/${data.id}`);
  }
  return <>
    <h1>Examinations</h1><Notice error={error} />
    <label htmlFor="nt">Trade for the new exam</label><select id="nt" className="field" value={trade} onChange={e => setTrade(e.target.value)}>{trades.map(t => <option key={t.name}>{t.name}</option>)}</select>
    <button className="btn" onClick={create} disabled={busy || !exams}>+ New exam</button>
    <div className="grid">{exams?.map(e => <article className="card" key={e.id}>
      <span className="tag">{e.is_published ? "Published" : "Draft"}</span><h3>{e.title}</h3>
      <p className="muted">{[e.trade, e.year, e.subject].filter(Boolean).join(" • ")}</p><p>{e.total_questions || 0} questions • {e.duration_minutes} minutes</p>
      <Link className="btn" href={`/admin/exams/${e.id}`}>Manage</Link>
    </article>)}</div>
    {exams?.length === 0 && <p className="muted">No exams yet.</p>}
  </>;
}
export default function Page() { return <AdminShell><Exams /></AdminShell>; }
