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
  const yearTotal = yearItems.reduce((n, i) => n + i.available, 0);
  const max = yearItems.filter(i => picked.includes(i.module)).reduce((n, i) => n + i.available, 0);
  const toggle = (names: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...names])] : picked.filter(x => !names.includes(x)));

  return <><Header title="PRACTICE" /><main className="wrap">
    <div className="row"><h1>Practice tests</h1><button className="btn secondary" onClick={() => router.push("/dashboard")}>Back</button></div>
    <Notice error={perr || error} />
    {items?.length === 0 && !error && <p className="card">No practice questions are open yet. Ask your instructor to approve questions.</p>}
    {!!items?.length && <>
      <section className="card"><h2>Step 1: Trade</h2>
        <div className="actions"><button className="btn" type="button" aria-pressed="true">Turner</button></div></section>
      <section className="card"><h2>Step 2: Year</h2>
        <div className="actions">{[1, 2].map(y => { const n = items.filter(i => i.year === y).reduce((a, i) => a + i.available, 0);
          return <button key={y} type="button" className={year === y ? "btn" : "btn secondary"} aria-pressed={year === y} disabled={!n} onClick={() => { setYear(y); setPicked([]); }}>{y === 1 ? "1st Year" : "2nd Year"} <small>({n} questions)</small></button>; })}</div>
        {year === null && <p className="muted">Choose your year to see its modules.</p>}</section>
      {year !== null && <>
      <section className="card"><h2>Step 3: Whole {year === 1 ? "1st" : "2nd"} year, all modules together</h2>
        <p className="muted">Questions from every module of the year, mixed.</p>
        <div className="grid">
        {PATTERNS.filter(p => p.years.includes(year) && p.years.length === 1 || p.id === "monthly").map(p => { const parts = mock(p.id); const total = parts.reduce((n, x) => n + Math.min(x.need, x.list.reduce((a, i) => a + i.available, 0)), 0); const full = Object.values(p.counts).reduce((a, b) => a + b, 0);
          return <div className="card" key={p.id}><h3>{p.name}</h3><p className="muted">{p.minutes} minutes{total < full ? ` • only ${total} questions available now` : ""}</p>
            <button className="btn" disabled={busy || !total} onClick={() => begin(`${year === 1 ? "1st" : "2nd"} year ${p.name}`, parts.map(x => ({ modules: x.list.map(i => i.module), count: x.need })), p.minutes, p.marks)}>Start</button></div>; })}
        </div>
        <button className="btn full gap-top" disabled={busy || !yearTotal} onClick={() => begin(`${year === 1 ? "1st" : "2nd"} year - all modules`, [{ modules: yearItems.map(i => i.module), count: Math.min(count, yearTotal, 150) }], minutes, 1)}>{busy ? "Preparing..." : `Practice whole ${year === 1 ? "1st" : "2nd"} year (${Math.min(count, yearTotal, 150)} questions, ${minutes} min)`}</button>
      </section>
      <section className="card"><h2>Or choose modules</h2>
        <p className="muted">Tick one module, several modules, or a whole subject of the {year === 1 ? "1st" : "2nd"} year.</p>
        {SECTIONS.map(sec => { const mine = yearItems.filter(i => i.section === sec); if (!mine.length) return null; return <fieldset className="modules" key={sec}>
          <legend><label className="check"><input type="checkbox" checked={mine.every(i => picked.includes(i.module))} onChange={e => toggle(mine.map(i => i.module), e.target.checked)} /> <b>{sectionLabel(sec)} (all)</b></label></legend>
          {mine.map(i => <label className="pick" key={i.module}><input type="checkbox" checked={picked.includes(i.module)} onChange={e => toggle([i.module], e.target.checked)} /><span style={{ flex: 1 }}>{i.module}<br /><small className="muted">{i.available} questions</small></span></label>)}
        </fieldset>; })}
        <label>Number of questions</label><input className="field" type="number" min={1} max={150} value={count} onChange={e => setCount(Number(e.target.value))} />
        <label>Time (minutes)</label><input className="field" type="number" min={1} max={180} value={minutes} onChange={e => setMinutes(Number(e.target.value))} />
        <p><b>{picked.length}</b> module(s) selected • {max} questions available</p>
        <button className="btn full" disabled={busy || !picked.length || count < 1 || minutes < 1} onClick={() => {
          // share the questions evenly between the chosen modules
          let left = Math.min(count, max, 150); const share: Record<string, number> = {};
          while (left > 0) for (const i of yearItems.filter(x => picked.includes(x.module))) if (left > 0 && (share[i.module] || 0) < i.available) { share[i.module] = (share[i.module] || 0) + 1; left--; }
          const names = Object.keys(share);
          if (names.length > 20) begin("Combined practice", [{ modules: names, count: Math.min(count, 150) }], minutes, 1);
          else begin(names.length === 1 ? `Practice: ${names[0]}` : "Combined practice", names.map(n => ({ modules: [n], count: share[n] })), minutes, 1);
        }}>{busy ? "Preparing..." : "Start practice"}</button>
      </section></>}
    </>}
  </main></>;
}
