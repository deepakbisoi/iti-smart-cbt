import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy Policy | ITI Topper" };
const EMAIL = "deepak.bisoi@gmail.com";

export default function Privacy() {
  return <main className="wrap narrow"><section className="card">
    <h1>Privacy Policy</h1>
    <p className="muted">ITI Topper, last updated 13 December 2026</p>
    <p>ITI Topper is a practice and examination app for ITI students. It is run by Dipak Bisoi, Assistant Training Officer (Turner), Government ITI Hinjilicut, Odisha, India. This page explains what we collect, why, and your choices.</p>

    <h2>What we collect</h2>
    <ul>
      <li><b>Account details:</b> your name, trade, year, your college, and your email address or mobile number. A password is also used, but it is stored only in a scrambled form that nobody, including us, can read.</li>
      <li><b>Exam and practice activity:</b> the tests you start, the answers you choose, your scores, and the time you took.</li>
      <li><b>Monitoring signals (only in exams where your instructor turns monitoring on):</b> the camera and microphone are used on your own phone to notice things like no face, a second person, or loud talking. <b>No video or audio is recorded or uploaded.</b> Only the type of warning (for example &quot;face missing&quot;) and the time are saved, so your instructor can review them.</li>
    </ul>

    <h2>Why we use it</h2>
    <ul>
      <li>To let you log in and take practice tests and exams.</li>
      <li>To show you your results and to show your instructor the results of the students of their own college.</li>
      <li>To keep exams fair.</li>
    </ul>
    <p>We do not sell your data. We do not show advertisements. We do not use your data for advertising or share it with advertisers.</p>

    <h2>Who can see your data</h2>
    <ul>
      <li>You can see your own account and results.</li>
      <li>The instructors (admins) of your own college can see your name, contact detail, trade, year and results. Instructors of other colleges cannot see them.</li>
      <li>The app&apos;s main administrator can see the data of all colleges to manage the service.</li>
    </ul>

    <h2>Where it is stored</h2>
    <p>Your data is stored with Supabase, a database service, and the website is delivered by Vercel. Data is sent over an encrypted connection (HTTPS).</p>

    <h2>Keeping and deleting your data</h2>
    <p>We keep your data while your account exists. You can delete your account and all your results yourself inside the app: open <b>Account</b> and tap <b>Delete my account</b>. You can also ask by email. See <Link className="link" href="/delete-account">how to delete your account</Link>.</p>

    <h2>Children</h2>
    <p>ITI Topper is meant for ITI students, who are usually 14 years or older. It is not for young children. If you think a child has given us data by mistake, write to us and we will delete it.</p>

    <h2>Contact</h2>
    <p>For any question about your data, write to <a className="link" href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p>
    <p className="muted">We may update this page. The date at the top shows the latest version.</p>
    <p><Link className="btn secondary" href="/">Back to ITI Topper</Link></p>
  </section></main>;
}
