# ITI Topper — Turner

Website and installable phone app (PWA) for ITI computer based tests. Next.js + Supabase, hosted on Vercel.

## Setup (in this order)

1. **Database:** Supabase → SQL Editor → paste all of `supabase/setup.sql` → Run.
   It keeps your rows, but replaces the security rules on the app tables and may adjust column types. Take a backup first.
2. **Questions:** load the starter question file (kept privately, not in this repository because it holds the answers) the same way; questions arrive as drafts.
3. **First admin** (skip if you have one): use the lines at the bottom of `setup.sql`.
4. **Vercel → Settings → Environment Variables:**
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret key; never put it in GitHub, never prefix it with `NEXT_PUBLIC_`)
5. Upload this code to GitHub, keeping the folder structure. Vercel deploys it.

## Using it

1. Admin → Students: add one by one or from CSV.
2. Admin → Questions: check the drafts (filter by module), then **Approve**.
3. Admin → Exams → New exam → choose a pattern or modules → **Build paper** → Save questions → Publish → Create code.
4. Students log in with Student ID, enter the code, pass the camera/microphone check and start.
5. Admin → Results: marks, warnings log, CSV download, retake.

## Paper patterns

| Pattern | Questions | Marks | Time |
|---|---|---|---|
| Monthly test | 20 TT, 10 WSC, 10 ED, 10 ES | 50 | 60 min |
| 1st year / 2nd year / combined mock | 38 TT, 6 WSC, 6 ED, 25 ES | 150 | 120 min |
| Module-wise | your choice | your choice | your choice |

Mock counts follow the DGT AITT July 2025 CBT guidelines for 2-year engineering trades. Check the latest DGT circular before each session.

Practice tests hide any question that is in a **published official exam**. Unpublish an old exam to return its questions to practice, or untick "practice" on a question to keep it for official exams only.

## Exam monitoring

Per exam: camera (no face, second person, movement, covered camera) and microphone (talking/loud sound).
Leaving the screen or full screen also counts. At the warning limit (default 3) the exam is submitted and an alarm sounds.
Video and sound are analysed on the student's device and are not recorded or uploaded.

**Limits:** a website cannot stop screenshots on every device or a photo taken with a second phone, and a skilled user can get around browser checks.
Noise or poor light can cause false warnings. Keep an invigilator in the room, tell students about monitoring, and test in your own lab first.

## Phone app

Open the website in Chrome → ⋮ → "Add to Home screen" / "Install app". Internet is required during a test.

## Not included

Instructor role, Play Store APK, bilingual question papers, AI question generation, full offline exams.

Starter questions are written from DGT syllabus topics. They are not past examination papers.
Syllabus: https://dgt.gov.in/sites/default/files/2023-12/Turner_CTS2.0_NSQF-4.pdf
Database: Supabase Mumbai
