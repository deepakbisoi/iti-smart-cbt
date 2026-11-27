-- ITI SMART CBT Phase 1 RPC functions
-- Review and run in Supabase SQL Editor after the base tables exist.
-- This adds server-side start, question retrieval and submission.
-- Access code TURNER001 is stored as SHA-256 in exam_access_codes.code_hash.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS ends_at timestamptz;

CREATE OR REPLACE FUNCTION public.start_exam(p_exam_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_exam public.exams%rowtype;
  v_code public.exam_access_codes%rowtype;
  v_attempt uuid;
  v_end timestamptz;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Please log in first'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_user AND role='student') THEN
    RAISE EXCEPTION 'Student account required';
  END IF;
  SELECT * INTO v_exam FROM public.exams WHERE id=p_exam_id AND is_published=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exam is not published'; END IF;

  SELECT * INTO v_code
  FROM public.exam_access_codes
  WHERE code_hash=encode(extensions.digest(upper(trim(p_code)), 'sha256'), 'hex')
    AND exam_id=p_exam_id AND is_active=true
    AND (expires_at IS NULL OR expires_at>now())
    AND used_count<max_uses
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or expired examination code'; END IF;

  IF EXISTS (SELECT 1 FROM public.attempts WHERE exam_id=p_exam_id AND student_id=v_user AND status='submitted') THEN
    RAISE EXCEPTION 'You have already submitted this examination';
  END IF;
  IF EXISTS (SELECT 1 FROM public.attempts WHERE exam_id=p_exam_id AND student_id=v_user AND status='in_progress') THEN
    SELECT id, ends_at INTO v_attempt, v_end FROM public.attempts
    WHERE exam_id=p_exam_id AND student_id=v_user AND status='in_progress'
    ORDER BY started_at DESC LIMIT 1;
    IF v_end IS NOT NULL AND v_end>now() THEN
      RETURN jsonb_build_object('attempt_id',v_attempt,'ends_at',v_end);
    END IF;
    UPDATE public.attempts SET status='expired', submitted_at=now()
    WHERE id=v_attempt;
  END IF;

  INSERT INTO public.attempts(exam_id,student_id,total_questions,status,ends_at)
  SELECT p_exam_id,v_user,count(*),'in_progress',now()+(v_exam.duration_minutes||' minutes')::interval
  FROM public.exam_questions eq
  JOIN public.questions q ON q.id=eq.question_id
  WHERE eq.exam_id=p_exam_id AND q.approval_status='approved'
  RETURNING id, ends_at INTO v_attempt,v_end;

  IF v_attempt IS NULL THEN RAISE EXCEPTION 'No approved questions mapped to this exam'; END IF;
  UPDATE public.exam_access_codes SET used_count=used_count+1 WHERE id=v_code.id;
  RETURN jsonb_build_object('attempt_id',v_attempt,'ends_at',v_end);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_attempt_questions(p_attempt_id uuid)
RETURNS TABLE(id uuid, question_text text, options jsonb, sort_order integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.attempts a
    WHERE a.id=p_attempt_id AND a.student_id=auth.uid()
      AND a.status='in_progress' AND a.ends_at>now()
  ) THEN RAISE EXCEPTION 'Attempt not found, expired or not authorized'; END IF;

  RETURN QUERY
  SELECT q.id,q.question_text,q.options,eq.sort_order
  FROM public.attempts a
  JOIN public.exam_questions eq ON eq.exam_id=a.exam_id
  JOIN public.questions q ON q.id=eq.question_id
  WHERE a.id=p_attempt_id AND q.approval_status='approved'
  ORDER BY eq.sort_order;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_exam_attempt(p_attempt_id uuid, p_answers jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_exam_id uuid;
  v_marks numeric;
  v_negative numeric;
  v_total integer;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_blank integer := 0;
  v_score numeric := 0;
  r record;
  v_choice text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT a.exam_id,e.marks_per_question,e.negative_marks,a.total_questions
  INTO v_exam_id,v_marks,v_negative,v_total
  FROM public.attempts a JOIN public.exams e ON e.id=a.exam_id
  WHERE a.id=p_attempt_id AND a.student_id=v_user
    AND a.status='in_progress';
  IF NOT FOUND THEN RAISE EXCEPTION 'Attempt not found or already submitted'; END IF;

  FOR r IN
    SELECT q.id,q.correct_option
    FROM public.exam_questions eq
    JOIN public.questions q ON q.id=eq.question_id
    WHERE eq.exam_id=v_exam_id AND q.approval_status='approved'
    ORDER BY eq.sort_order
  LOOP
    v_choice := lower(nullif(p_answers->>r.id::text,''));
    IF v_choice IS NULL THEN
      v_blank:=v_blank+1;
    ELSIF v_choice=lower(r.correct_option) THEN
      v_correct:=v_correct+1; v_score:=v_score+v_marks;
    ELSE
      v_wrong:=v_wrong+1; v_score:=v_score-v_negative;
    END IF;
    INSERT INTO public.attempt_answers(attempt_id,question_id,selected_option,is_correct,marks_awarded)
    VALUES(p_attempt_id,r.id,v_choice,coalesce(v_choice=lower(r.correct_option),false),
      CASE WHEN v_choice IS NULL THEN 0 WHEN v_choice=lower(r.correct_option) THEN v_marks ELSE -v_negative END)
    ON CONFLICT(attempt_id,question_id) DO UPDATE SET
      selected_option=EXCLUDED.selected_option,is_correct=EXCLUDED.is_correct,marks_awarded=EXCLUDED.marks_awarded;
  END LOOP;

  UPDATE public.attempts SET
    submitted_at=now(),score=greatest(v_score,0),correct_count=v_correct,
    wrong_count=v_wrong,unanswered_count=v_blank,
    percentage=round(greatest(v_score,0)/nullif(v_total*v_marks,0)*100,2),
    status=CASE WHEN ends_at<=now() THEN 'expired' ELSE 'submitted' END
  WHERE id=p_attempt_id;

  RETURN p_attempt_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_exam(uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_attempt_questions(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_exam_attempt(uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_exam(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_questions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_exam_attempt(uuid,jsonb) TO authenticated;
