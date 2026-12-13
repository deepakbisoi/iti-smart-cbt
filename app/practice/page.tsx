"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, useProfile } from "@/components/ui";
import { PATTERNS, SECTIONS, errorText, sectionLabel } from "@/lib/util";

type Item = { year: number; section: string; module: string; available: number };

export default function Practice() {
  const { profile, error: perr } = useProfile("student");
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState(20); const [minutes, setMinutes] = useState(20);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!profile) return;
    createClient().rpc("practice_catalog").then(({ data, error }) => { if (error) setError(errorText(error)); setItems(data || []); });
  }, [profile]);

  async function begin(title: string, parts: { modules: string[]; count: number }[], mins: number, marks: number) {
    setBusy(true); setError("");
    const { data, error } = await createClient().rpc("start_practice", { p_title: title, p_parts: parts, p_minutes: mins, p_marks: marks });
    if (error) { setError(errorText(error)); setBusy(false); } else router.push(`/exam/${data}`);
  }
  const mock = (id: string) => {
    const p = PATTERNS.find(x => x.id === id)!;
    return Object.entries(p.counts).map(([section, n]) => ({ section, need: n, list: (items || []).filter(i => i.section === section && i.year === year) }));
  };
  const yearItems = (items || []).filter(i => i.year === year);
  const subjItems = yearItems.filter(i => i.section === subject);
  const subjTotal = subjItems.reduce((n, i) => n + i.available, 0);
  const yearTotal = yearItems.reduce((n, i) => n + i.available, 0);
  const max = subjItems.filter(i => picked.includes(i.module)).reduce((n, i) => n + i.available, 0);
  const toggle = (names: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...names])] : picked.filter(x => !names.includes(x)));

  return <><Header title="PRACTICE" /><main className="wrap">
    <div className="row"><h1>Practice tests</h1><button className="btn secondary" onClick={() => router.push("/dashboard")}>Back</button></div>
    <Notice error={perr || error} />
    {items?.length === 0 && !error && <p className="card">Practice questions for <b>{profile?.trade || "your trade"}</b> are being added. Please check again soon, or ask your instructor.</p>}
    {!!items?.length && <>
      <section className="card"><h2>Step 1: Trade</h2>
        <div className="actions"><button className="btn" type="button" aria-pressed="true">{profile?.trade || "Turner"}</button></div></section>
      <section className="card"><h2>Step 2: Year</h2>
        <div className="actions">{[1, 2].map(y => { const n = items.filter(i => i.year === y).reduce((a, i) => a + i.available, 0);
          return <button key={y} type="button" className={year === y ? "btn" : "btn secondary"} aria-pressed={year === y} disabled={!n} onClick={() => { setYear(y); setSubject(null); setPicked([]); }}>{y === 1 ? "1st Year" : "2nd Year"} <small>({n} questions)</small></button>; })}</div>
        {year === null && <p className="muted">Choose your year to see its modules.</p>}</section>
      {year !== null && <>
      <section className="card"><h2>Step 3: Subject</h2>
        <div className="actions">{SECTIONS.map(sec => { const n = yearItems.filter(i => i.section === sec).reduce((a, i) => a + i.available, 0); if (!n) return null;
          return <button key={sec} type="button" className={subject === sec ? "btn" : "btn secondary"} aria-pressed={subject === sec} onClick={() => { setSubject(sec); setPicked([]); }}>{sectionLabel(sec)} <small>({n})</small></button>; })}</div>
        {subject === null && <p className="muted">Choose a subject. Only that subject&apos;s questions will come.</p>}</section>
      {subject !== null && <section className="card"><h2>Step 4: {sectionLabel(subject)} modules</h2>
        <p className="muted">Tick one module or several modules, or practise the whole subject together.</p>
        <fieldset className="modules">
          <legend><label className="check"><input type="checkbox" checked={subjItems.every(i => picked.includes(i.module))} onChange={e => toggle(subjItems.map(i => i.module), e.target.checked)} /> <b>All {sectionLabel(subject)} modules</b></label></legend>
          {subjItems.map(i => <label className="pick" key={i.module}><input type="checkbox" checked={picked.includes(i.module)} onChange={e => toggle([i.module], e.target.checked)} /><span style={{ flex: 1 }}>{i.module}<br /><small className="muted">{i.available} questions</small></span></label>)}
        </fieldset>
        <label>Number of questions</label><input className="field" type="number" min={1} max={150} value={count} onChange={e => setCount(Number(e.target.value))} />
        <label>Time (minutes)</label><input className="field" type="number" min={1} max={180} value={minutes} onChange={e => setMinutes(Number(e.target.value))} />
        <p><b>{picked.length}</b> module(s) selected • {max} questions available</p>
        <button className="btn full" disabled={busy || !picked.length || count < 1 || minutes < 1} onClick={() => {
          // share the questions evenly between the chosen modules
          let left = Math.min(count, max, 150); const share: Record<string, number> = {};
          while (left > 0) for (const i of subjItems.filter(x => picked.includes(x.module))) if (left > 0 && (share[i.module] || 0) < i.available) { share[i.module] = (share[i.module] || 0) + 1; left--; }
          const names = Object.keys(share);
          if (names.length > 20) begin("Combined practice", [{ modules: names, count: Math.min(count, 150) }], minutes, 1);
          else begin(names.length === 1 ? `Practice: ${names[0]}` : "Combined practice", names.map(n => ({ modules: [n], count: share[n] })), minutes, 1);
        }}>{busy ? "Preparing..." : "Start practice"}</button>
        <button className="btn secondary full" disabled={busy || !subjTotal} onClick={() => begin(`${year === 1 ? "1st" : "2nd"} year ${sectionLabel(subject)} - all modules`, [{ modules: subjItems.map(i => i.module), count: Math.min(count, subjTotal, 150) }], minutes, 1)}>Practice whole subject (random {Math.min(count, subjTotal, 150)} questions)</button>
        <p className="muted">Every time you start, a fresh set of different questions is chosen at random.</p>
      </section>}
      <details className="card"><summary><b>Full mock test (all subjects together, exam pattern)</b></summary><div className="grid gap-top">
        {PATTERNS.filter(p => p.years.includes(year) && p.years.length === 1 || p.id === "monthly").map(p => { const parts = mock(p.id); const total = parts.reduce((n, x) => n + Math.min(x.need, x.list.reduce((a, i) => a + i.available, 0)), 0); const full = Object.values(p.counts).reduce((a, b) => a + b, 0);
          return <div className="card" key={p.id}><h3>{p.name}</h3><p className="muted">{p.minutes} minutes{total < full ? ` • only ${total} questions available now` : ""}</p>
            <button className="btn" disabled={busy || !total} onClick={() => begin(`${year === 1 ? "1st" : "2nd"} year ${p.name}`, parts.map(x => ({ modules: x.list.map(i => i.module), count: x.need })), p.minutes, p.marks)}>Start</button></div>; })}
      </div></details></>}
    </>}
  </main></>;
}
