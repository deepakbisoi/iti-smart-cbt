"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { errorText } from "@/lib/util";

function Overview() {
  const [n, setN] = useState<number[]>([]); const [fresh, setFresh] = useState(0); const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const s = createClient();
        const f = await s.rpc("finalize_expired"); if (f.error) throw f.error;
        const count = { count: "exact" as const, head: true };
        const all = await Promise.all([
          s.from("profiles").select("id", count).eq("role", "student"),
          s.from("questions").select("id", count),
          s.from("exams").select("id", count).eq("kind", "official"),
          s.from("attempts").select("id,exams!inner(kind)", count).eq("exams.kind", "official"),
        ]);
        all.forEach(r => { if (r.error) throw r.error; });
        setN(all.map(r => r.count || 0));
        const g = await s.rpc("admin_signups", { p: { action: "count" } }); setFresh(Number(g.data?.new || 0));
      } catch (e) { setError(errorText(e)); }
    })();
  }, []);
  const cards = [["Students", "/admin/students"], ["Questions", "/admin/questions"], ["Examinations", "/admin/exams"], ["Attempts", "/admin/results"]];
  return <>
    <h1>Admin Dashboard</h1><Notice error={error} />
    {fresh > 0 && <Link className="card" href="/admin/students"><b>{fresh} new student{fresh > 1 ? "s" : ""} created an account.</b> Tap to see who.</Link>}
    <div className="grid">{cards.map(([label, href], i) => <Link className="card" href={href} key={label}><div className="muted">{label}</div><div className="stat">{n[i] ?? "…"}</div></Link>)}</div>
    <section className="card"><h2>How to hold a monthly test</h2><ol>
      <li><Link className="link" href="/admin/students">Add students</Link> (one by one or from a CSV file).</li>
      <li><Link className="link" href="/admin/questions">Add questions</Link> with their section.</li>
      <li><Link className="link" href="/admin/exams">Create an exam</Link> choose a pattern (monthly, 1st year, 2nd year or combined) or modules, and tap “Build paper”.</li>
      <li>Publish it, create an access code and tell the code to students in class.</li>
      <li>See marks in <Link className="link" href="/admin/results">Results</Link> and download the sheet.</li>
    </ol></section>
  </>;
}
export default function Page() { return <AdminShell><Overview /></AdminShell>; }
