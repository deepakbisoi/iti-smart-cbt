# ITI SMART CBT — Phase 1 Starter (Turner)

A mobile-friendly Next.js + Supabase starter for an ITI computer-based test platform.

## Important status

This ZIP contains the website source code and a database hardening SQL file. Your current Supabase database has the base tables and initial RLS policies created during the guided setup. **The exam RPC functions in `supabase/phase1_functions.sql` must be installed and tested before students can start or submit a real exam.** Do not use this starter for a high-stakes or official exam until security, timer enforcement, autosave/recovery, load testing and admin permissions have been independently tested.

## 1. Supabase keys

In Supabase Dashboard → Project Settings → API, copy:
- Project URL
- Publishable key (older projects may label this anon/public key)

Create `.env.local` in the project root using `.env.example`. Never put a secret/service-role key in a `NEXT_PUBLIC_` variable or in browser code.

## 2. Install dependencies

Requires Node.js 20.9+.

```bash
npm install
npm run dev
```

## 3. Deploy from a phone

1. Create a GitHub repository named `iti-smart-cbt`.
2. Upload the extracted project files and folders (not the ZIP itself).
3. Import the repository at https://vercel.com/new.
4. In Vercel → Project → Settings → Environment Variables, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Deploy.

You can also use GitHub's mobile website to upload files, but uploading a whole folder tree from a phone can be awkward. A GitHub web upload or a browser-based editor is usually easier than editing source files on a phone.

## 4. Create users

Create users in Supabase → Authentication → Users. Then insert matching rows into `public.profiles`. Use an admin-only server process for bulk account creation; never expose the Supabase service-role key in the browser.

## 5. Database compatibility

The app expects the tables created in the guided setup:
`profiles`, `exams`, `exam_access_codes`, `questions`, `exam_questions`, `attempts`, `attempt_answers`.

Run `supabase/phase1_functions.sql` in the Supabase SQL Editor after reviewing it. It adds server-side RPC functions for starting, reading and submitting an attempt. This script is intended for the schema from the guided setup.

## Current app features

- Email/password Supabase login
- Role-based student/admin landing pages
- Published exam listing for students
- Admin overview counts and exam list
- Access-code entry UI
- Exam question navigation UI
- Result summary UI

## Not yet complete

- Admin CRUD for questions and exams
- Bulk student import and Student ID login alias
- Access-code creation UI
- Full result review with each correct/incorrect answer
- Autosave and resume after network interruption
- Production-grade timer/anti-cheating controls
- AI syllabus question generator and review workflow
- Audit logs, rate limits, backups and load/security testing
