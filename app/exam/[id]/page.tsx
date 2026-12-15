"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Header, Notice, useProfile } from "@/components/ui";
import { ExamScreen, type Answers, type Q } from "@/components/cbt/ExamScreen";
import { DeviceCheck, Preview } from "@/components/cbt/DeviceCheck";
import { Monitor, VIOLATION_TEXT, alarm, unlockSound, type Status, type ViolationKind } from "@/lib/proctor";
import { errorText } from "@/lib/util";

type Exam = { title: string; duration_minutes: number; total_questions: number; marks_per_question: number; negative_marks: number; kind: string; proctor_camera: boolean; proctor_mic: boolean; max_warnings: number; auto_submit: boolean };
type Start = { attempt_id: string; ends_at: string; server_now: string; answers: Answers | null; finished: boolean };

const backupKey = (a: string) => `cbt-answers-${a}`;
function readBackup(a: string): Answers | null {
  try { const v = localStorage.getItem(backupKey(a)); return v ? JSON.parse(v) : null; } catch { return null; }
}
function writeBackup(a: string, v: Answers | null) {
  try { if (v) localStorage.setItem(backupKey(a), JSON.stringify(v)); else localStorage.removeItem(backupKey(a)); } catch { /* storage blocked */ }
}
const leaveFullscreen = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };

export default function ExamPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { profile, error: perr } = useProfile("student");

  const [exam, setExam] = useState<Exam | null>(null);
  const [running, setRunning] = useState(false); // an unfinished attempt exists
  const [code, setCode] = useState("");
  const [agree, setAgree] = useState(false);
  const [attempt, setAttempt] = useState("");
  const [questions, setQuestions] = useState<Q[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "offline">("saved");
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [warnings, setWarnings] = useState(0);
  const [warning, setWarning] = useState<ViolationKind | null>(null);
  const [terminated, setTerminated] = useState<ViolationKind | null>(null);
  const [needFull, setNeedFull] = useState(false);

  const answersRef = useRef<Answers>({});
  const attemptRef = useRef("");
  const submitting = useRef(false);
  const finished = useRef(false);
  const lastTry = useRef(0);
  const dirty = useRef(false);
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const warnChain = useRef<Promise<void>>(Promise.resolve());
  const warnCount = useRef(0);
  const monitorRef = useRef<Monitor | null>(null);
  const onViolation = useRef<(k: ViolationKind) => void>(() => {});

  const monitored = !!exam && exam.kind === "official" && (exam.proctor_camera || exam.proctor_mic);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      try {
        const s = createClient();
        const [ex, at] = await Promise.all([
          s.from("exams").select("title,duration_minutes,total_questions,marks_per_question,negative_marks,kind,proctor_camera,proctor_mic,max_warnings,auto_submit").eq("id", id).maybeSingle(),
          s.from("attempts").select("id,status,warnings").eq("exam_id", id).eq("student_id", profile.id),
        ]);
        if (ex.error) throw ex.error; if (at.error) throw at.error;
        const open = at.data?.find(a => a.status === "in_progress");
        if (!open && at.data?.length) { router.replace(`/result/${at.data[0].id}`); return; }
        let exam: Exam | null = ex.data as Exam | null;
        if (!exam && !open) { const c = await s.rpc("exam_card", { p_id: id }); if (c.error) throw c.error; exam = ((c.data as Exam[] | null) || [])[0] || null; }
        if (!exam) throw new Error("This examination is not available.");
        let local = 0; try { local = open ? Number(localStorage.getItem(`cbt-warnings-${open.id}`)) || 0 : 0; } catch { /* storage blocked */ }
        warnCount.current = Math.max(open?.warnings || 0, local); setWarnings(warnCount.current);
        try { const c = sessionStorage.getItem(`cbt-code-${id}`); if (c) setCode(c); } catch { /* ignore */ }
        setRunning(!!open); setExam(exam);
      } catch (e) { setError(errorText(e)); }
    })();
  }, [profile, id, router]);

  useEffect(() => () => { monitorRef.current?.stop(); leaveFullscreen(); }, []);

  async function allowDevices() {
    if (!exam) return;
    unlockSound(); setBusy(true); setError("");
    const m = new Monitor({ camera: exam.proctor_camera, mic: exam.proctor_mic, onViolation: k => onViolation.current(k), onStatus: setStatus });
    try { monitorRef.current = m; await m.start(); setMonitor(m); }
    catch (e) { m.stop(); monitorRef.current = null; setError(errorText(e)); }
    finally { setBusy(false); }
  }

  async function start(e: React.FormEvent) {
    e.preventDefault(); if (!exam) return;
    unlockSound(); setBusy(true); setError("");
    if (monitored) await document.documentElement.requestFullscreen?.().catch(() => {});
    try {
      const s = createClient();
      const { data, error } = await s.rpc("start_exam", { p_exam_id: id, p_code: code });
      if (error) throw error;
      const r = data as Start;
      if (r.finished) { writeBackup(r.attempt_id, null); router.replace(`/result/${r.attempt_id}`); return; }
      const { data: qs, error: qerr } = await s.rpc("get_attempt_questions", { p_attempt_id: r.attempt_id });
      if (qerr) throw qerr;
      if (!qs?.length) throw new Error("No approved questions found for this examination.");
      const backup = readBackup(r.attempt_id);
      const first = backup || r.answers || {};
      answersRef.current = first; attemptRef.current = r.attempt_id; dirty.current = !!backup;
      setAnswers(first); setQuestions(qs as Q[]); setAttempt(r.attempt_id);
      setDeadline(Date.now() + (new Date(r.ends_at).getTime() - new Date(r.server_now).getTime()));
      monitorRef.current?.arm();
    } catch (err) { setError(errorText(err)); leaveFullscreen(); }
    finally { setBusy(false); }
  }

  const done = useCallback(() => {
    finished.current = true;
    writeBackup(attemptRef.current, null);
    monitorRef.current?.stop(); leaveFullscreen();
  }, []);

  const save = useCallback(() => {
    saveChain.current = saveChain.current.then(async () => {
      if (!dirty.current || submitting.current || finished.current || !attemptRef.current) return;
      const snapshot = answersRef.current;
      setSaved("saving");
      try {
        const { error } = await createClient().rpc("save_answers", { p_attempt_id: attemptRef.current, p_answers: snapshot });
        if (error) throw error;
        if (snapshot === answersRef.current) { dirty.current = false; setSaved("saved"); }
      } catch { setSaved("offline"); }
    });
  }, []);

  useEffect(() => { if (!attempt) return; const t = setTimeout(save, 700); return () => clearTimeout(t); }, [answers, attempt, save]);
  useEffect(() => {
    if (!attempt) return;
    const retry = setInterval(save, 8000);
    const warn = (e: BeforeUnloadEvent) => { if (!submitting.current && !finished.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn); window.addEventListener("online", save);
    return () => { clearInterval(retry); window.removeEventListener("beforeunload", warn); window.removeEventListener("online", save); };
  }, [attempt, save]);

  function update(next: Answers) {
    answersRef.current = next; dirty.current = true;
    writeBackup(attemptRef.current, next); setAnswers(next);
  }

  const submit = useCallback(async () => {
    if (!attemptRef.current || submitting.current) return;
    submitting.current = true; lastTry.current = Date.now();
    setBusy(true); setError("");
    try {
      await saveChain.current;
      const { data, error } = await createClient().rpc("submit_exam_attempt", { p_attempt_id: attemptRef.current, p_answers: answersRef.current });
      if (error) throw error;
      done(); router.replace(`/result/${data}`);
    } catch (e) {
      submitting.current = false; setBusy(false);
      setError(`Submission failed: ${errorText(e)} Your answers are kept. Please try again.`);
    }
  }, [router, done]);

  // one warning at a time: tell the server, show the message, end at the limit
  onViolation.current = (kind: ViolationKind) => {
    warnChain.current = warnChain.current.then(async () => {
      if (!attemptRef.current || finished.current || submitting.current || !exam) return;
      let count = warnCount.current + 1, end = exam.auto_submit && count >= exam.max_warnings, recorded = false;
      try {
        const call = createClient().rpc("log_violation", { p_attempt_id: attemptRef.current, p_kind: kind, p_answers: answersRef.current });
        const { data, error } = await Promise.race([call, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 8000))]);
        if (error) throw error;
        count = Math.max(count, data.warnings); end = data.terminated || (exam.auto_submit && count >= exam.max_warnings); recorded = data.terminated;
      } catch { /* offline: count on this device */ }
      warnCount.current = count; setWarnings(count);
      try { localStorage.setItem(`cbt-warnings-${attemptRef.current}`, String(count)); } catch { /* storage blocked */ }
      if (end) {
        setTerminated(kind); setWarning(null); alarm(6);
        if (recorded) done();
        else { await submit(); }
      } else { setWarning(kind); alarm(exam.auto_submit ? 1.5 : 0.6); }
    });
  };

  // when warnings cannot end the exam, the message goes away by itself
  useEffect(() => {
    if (!warning || exam?.auto_submit) return;
    const t = setTimeout(() => setWarning(null), 10000); return () => clearTimeout(t);
  }, [warning, warnings, exam?.auto_submit]);

  useEffect(() => {
    if (!attempt || !monitored) return;
    let blurTimer: ReturnType<typeof setTimeout>;
    const armedAt = Date.now() + 4000;
    let last = 0;
    const left = (k: ViolationKind) => { const now = Date.now(); if (now < armedAt || now - last < 3000) return; last = now; onViolation.current(k); };
    const vis = () => { if (document.hidden) left("tab_switch"); };
    const blur = () => { if (matchMedia("(pointer: fine)").matches) blurTimer = setTimeout(() => { if (!document.hasFocus()) left("tab_switch"); }, 1500); };
    const focus = () => clearTimeout(blurTimer);
    let wasFull = !!document.fullscreenElement;
    setNeedFull(!wasFull && !!document.documentElement.requestFullscreen);
    const full = () => { const is = !!document.fullscreenElement; if (wasFull && !is && !finished.current) { left("fullscreen_exit"); setNeedFull(true); } if (is) setNeedFull(false); wasFull = is; };
    document.addEventListener("visibilitychange", vis); document.addEventListener("fullscreenchange", full);
    window.addEventListener("blur", blur); window.addEventListener("focus", focus);
    return () => { clearTimeout(blurTimer); document.removeEventListener("visibilitychange", vis); document.removeEventListener("fullscreenchange", full); window.removeEventListener("blur", blur); window.removeEventListener("focus", focus); };
  }, [attempt, monitored]);

  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !finished.current && Date.now() - lastTry.current > 5000) submit();
    };
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t);
  }, [deadline, submit]);

  const timeUp = remaining === 0;
  const h = Math.floor((remaining || 0) / 3600), m = Math.floor(((remaining || 0) % 3600) / 60), sec = (remaining || 0) % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  const clock = remaining === null ? "--:--" : `${h ? two(h) + ":" : ""}${two(m)}:${two(sec)}`;

  if (terminated) return <div className="terminated"><h1>⛔ Examination ended</h1>
    <p>{VIOLATION_TEXT[terminated]}</p><p>The warning limit was reached. Your saved answers are submitted. Meet your instructor.</p>
    {error && <><p className="error">{error}</p><button className="btn" onClick={submit}>Try again</button></>}
    <button className="btn secondary" disabled={!finished.current} onClick={() => router.replace(`/result/${attemptRef.current}`)}>{finished.current ? "View result" : "Submitting..."}</button></div>;

  if (attempt) return <>
    <ExamScreen attempt={attempt} questions={questions} answers={answers} marks={exam?.marks_per_question ?? 1} negative={exam?.negative_marks ?? 0}
      candidate={profile?.full_name || ""} candidateId={profile?.student_code || ""} clock={clock} urgent={remaining !== null && remaining <= 300}
      locked={busy || timeUp} busy={busy} saveState={saved} error={error}
      camera={monitored && exam!.proctor_camera ? <div className="cam"><Preview monitor={monitor} className="cam-video" /><small className={status?.faces === 1 ? "good" : "bad"}>{status?.faces === 1 ? "● Monitoring" : status && !status.camera ? "● Too dark" : "● Check camera"}</small></div> : undefined}
      warnings={monitored ? `Warnings: ${warnings}${exam!.auto_submit ? ` of ${exam!.max_warnings}` : ""}` : undefined} onAnswer={update} onSubmit={submit} />
    {timeUp && <div className="overlay"><div className="card narrow"><h2>Time is over</h2><p>Submitting your answers...</p><Notice error={error} /><button className="btn" disabled={busy} onClick={submit}>Submit now</button></div></div>}
    {warning && !timeUp && !exam?.auto_submit && <div className="warnbar" role="alert"><span>⚠ <b>{VIOLATION_TEXT[warning]}</b><br />Your instructor can see this warning. Your exam continues.</span><button className="btn secondary" onClick={() => setWarning(null)}>OK</button></div>}
    {warning && !timeUp && exam?.auto_submit && <div className="overlay alert"><div className="card narrow" role="alertdialog"><h2>⚠ Warning {warnings} of {exam?.max_warnings}</h2><p><b>{VIOLATION_TEXT[warning]}</b></p><p>At warning {exam?.max_warnings} your examination ends automatically.</p>
      <button className="btn full" onClick={() => { setWarning(null); if (needFull) document.documentElement.requestFullscreen?.().catch(() => {}); }}>I understand, continue</button></div></div>}
    {needFull && !(warning && exam?.auto_submit) && !timeUp && <div className="overlay"><div className="card narrow"><h2>Full screen is required</h2><button className="btn full" onClick={() => document.documentElement.requestFullscreen().then(() => setNeedFull(false)).catch(() => setNeedFull(false))}>Return to full screen</button></div></div>}
  </>;

  const ready = !monitored || (!!monitor && (!exam!.proctor_camera || status?.faces === 1) && (!exam!.proctor_mic || !!status?.mic));
  return <>
    <Header title="EXAM"><button className="btn secondary" onClick={() => router.push("/dashboard")}>Exit</button></Header>
    <main className="wrap" style={{ maxWidth: 820 }}>
      <Notice error={perr} />
      {!exam ? <>{error ? <Notice error={error} /> : !perr && <p className="muted">Loading...</p>}</> :
        <section className="card">
          <h1>{exam.title}</h1>
          <p className="muted">Candidate: <b>{profile?.full_name}</b> {profile?.student_code}</p>
          <div className="facts"><div><small>Questions</small><b>{exam.total_questions}</b></div><div><small>Maximum marks</small><b>{exam.total_questions * exam.marks_per_question}</b></div><div><small>Time</small><b>{exam.duration_minutes} min</b></div><div><small>Negative marking</small><b>{exam.negative_marks ? exam.negative_marks : "No"}</b></div></div>
          <h3>Instructions</h3>
          <ol>
            <li>The timer starts when you press Start and does not stop. The exam submits itself when time is over.</li>
            <li>Choose one answer, then press <b>Save &amp; Next</b>. Answers are saved automatically.</li>
            <li>Use <b>Mark for Review &amp; Next</b> to return to a question. A marked answer is still counted.</li>
            <li>The palette shows: <i className="dot done">1</i> answered, <i className="dot skip">2</i> not answered, <i className="dot new">3</i> not visited, <i className="dot review">4</i> marked, <i className="dot both">5</i> answered and marked.</li>
            {monitored && <>
              <li><b>This examination is monitored.</b> Leaving the screen or full screen{exam.proctor_camera ? ", moving away, excess movement, another person, covering the camera" : ""}{exam.proctor_mic ? ", talking" : ""} gives a warning with a sound.</li>
              {exam.auto_submit ? <li>At <b>warning {exam.max_warnings}</b> the examination ends automatically.</li>
                : <li><b>Warnings do not end your examination.</b> Each warning is saved and your instructor can see it.</li>}
              <li>Sound and video are checked on this device only. They are not recorded or uploaded. The type and time of each warning is saved for the instructor.</li>
              <li>Turn on Do Not Disturb so calls and notifications do not cause warnings.</li>
            </>}
          </ol>
          {monitored && <DeviceCheck monitor={monitor} status={status} camera={exam.proctor_camera} mic={exam.proctor_mic} onAllow={allowDevices} busy={busy} />}
          {running && exam.kind === "official" && <p className="error">Your examination is already running and the time is counting. {warnings > 0 && `Warnings so far: ${warnings}.`} Resume now.</p>}
          <form onSubmit={start}>
            {!running && <><label htmlFor="code">Examination access code</label><input id="code" className="field" value={code} autoCapitalize="characters" autoComplete="off" onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Examination access code" /></>}
            <label className="check"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /> I have read the instructions and agree to follow them.</label>
            <Notice error={error} />
            <button className="btn full" disabled={busy || !agree || !ready || (!running && !code.trim())}>{busy ? "Please wait..." : !running ? "Start examination" : exam.kind === "practice" ? "Begin practice" : "Resume examination"}</button>
            {monitored && !ready && <p className="muted"><small>Start becomes active after the camera and microphone check passes.</small></p>}
          </form>
        </section>}
    </main>
  </>;
}
