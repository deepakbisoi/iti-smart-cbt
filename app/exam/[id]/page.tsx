"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import { createClient } from "@/lib/supabase/client";
import { useParams, useRouter } from "next/navigation";

type Q = {
  id: string;
  question_text: string;
  options: Record<string, string>;
  sort_order: number;
};

type StartExamResult = {
  attempt_id: string;
  ends_at: string;
};

export default function ExamPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [code, setCode] = useState("");
  const [attempt, setAttempt] = useState("");
  const [questions, setQuestions] = useState<Q[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ends, setEnds] = useState("");
  const [remaining, setRemaining] = useState(0);

  const answersRef = useRef(answers);
  const attemptRef = useRef(attempt);
  const submittingRef = useRef(false);
  const submittedRef = useRef(false);
  const autoSubmitAttemptedRef = useRef(false);

  answersRef.current = answers;
  attemptRef.current = attempt;

  async function start() {
    setBusy(true);
    setError("");

    try {
      const s = createClient();

      const { data, error } = await s.rpc("start_exam", {
        p_exam_id: params.id,
        p_code: code,
      });

      if (error) throw error;

      const result = data as StartExamResult;
      const a = result?.attempt_id;
      const deadline = result?.ends_at;

      if (!a || !deadline) {
        throw new Error("Invalid examination response.");
      }

      const { data: qs, error: qerr } = await s.rpc(
        "get_attempt_questions",
        { p_attempt_id: a }
      );

      if (qerr) throw qerr;

      if (!qs || qs.length === 0) {
        throw new Error("No approved questions found for this examination.");
      }

      setQuestions(qs as Q[]);
      setAttempt(a);
      attemptRef.current = a;
      setEnds(deadline);
      setRemaining(
        Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start exam.");
    } finally {
      setBusy(false);
    }
  }

  const submit = useCallback(async (autoSubmit = false) => {
    if (!attemptRef.current || submittingRef.current || submittedRef.current) {
      return;
    }

    if (autoSubmit) {
      if (autoSubmitAttemptedRef.current) return;
      autoSubmitAttemptedRef.current = true;
    } else {
      if (!confirm("Submit your examination now?")) return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError("");

    try {
      const s = createClient();

      const { data, error } = await s.rpc("submit_exam_attempt", {
        p_attempt_id: attemptRef.current,
        p_answers: answersRef.current,
      });

      if (error) throw error;

      if (!data) throw new Error("Submission did not return a result ID.");

      submittedRef.current = true;
      router.push(`/result/${data}`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Submission failed. Please try again."
      );
      submittingRef.current = false;
      autoSubmitAttemptedRef.current = true;
    } finally {
      setBusy(false);
    }
  }, [router]);
    useEffect(() => {
if (!ends || submittedRef.current) return;
    const updateTimer = () => {
      const seconds = Math.max(
        0,
        Math.ceil((new Date(ends).getTime() - Date.now()) / 1000)
      );

      setRemaining(seconds);

      if (seconds === 0) {
        submit(true);
      }
    };

    updateTimer();

    const timer = setInterval(updateTimer, 1000);

    return () => clearInterval(timer)
}, [ends, submit]);
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const q = questions[index];

  return (
    <>
      <header className="top">
        <div className="brand">ITI SMART CBT • EXAM</div>
        <button
          className="btn secondary"
          onClick={() => router.push("/dashboard")}
          disabled={!!attempt}
        >
          Exit
        </button>
      </header>

      <main className="wrap">
        {!attempt ? (
          <section className="card" style={{ maxWidth: 520, margin: "30px auto" }}>
            <h1>Enter examination code</h1>
            <p className="muted">
              Enter the code supplied by your instructor.
            </p>

            <input
              className="field"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Examination access code"
            />

            {error && <p className="error">{error}</p>}

            <button
              className="btn"
              disabled={busy || !code.trim()}
              onClick={start}
            >
              {busy ? "Checking..." : "Start examination"}
            </button>
          </section>
        ) : (
          <section className="card">
            <div className="row">
              <span className="tag">
                Question {index + 1} of {questions.length}
              </span>

              <span className="timer">
                Time Left: {String(minutes).padStart(2, "0")}:
                {String(seconds).padStart(2, "0")}
              </span>
            </div>

            {q ? (
              <>
                <p className="question">{q.question_text}</p>

                {Object.entries(q.options).map(([k, v]) => (
                  <label className="option" key={k}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={answers[q.id] === k}
                      disabled={busy}
                      onChange={() =>
                        setAnswers((a) => ({ ...a, [q.id]: k }))
                      }
                    />
                    {" "}{k.toUpperCase()}. {v}
                  </label>
                ))}

                <div className="row" style={{ marginTop: 20 }}>
                  <button
                    className="btn secondary"
                    disabled={index === 0 || busy}
                    onClick={() => setIndex((i) => i - 1)}
                  >
                    Previous
                  </button>

                  <span>{Object.keys(answers).length} answered</span>

                  {index < questions.length - 1 ? (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => setIndex((i) => i + 1)}
                    >
                      Next
                    </button>
                  ) : (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => submit(false)}
                    >
                      {busy ? "Submitting..." : "Submit exam"}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p>No questions were returned for this attempt.</p>
            )}

            {error && <p className="error">{error}</p>}
          </section>
        )}
      </main>
    </>
  );
           }

