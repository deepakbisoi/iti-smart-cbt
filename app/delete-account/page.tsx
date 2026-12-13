import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Delete your account | ITI Topper" };
const EMAIL = "deepak.bisoi@gmail.com";

export default function DeleteAccount() {
  return <main className="wrap narrow"><section className="card">
    <h1>Delete your ITI Topper account</h1>
    <h2>Option 1: do it yourself in the app</h2>
    <ol>
      <li>Log in to ITI Topper.</li>
      <li>Open <b>Account</b>.</li>
      <li>Tap <b>Delete my account</b> and confirm.</li>
    </ol>
    <p>Your account, your results and your practice tests are deleted at once and cannot be brought back.</p>
    <h2>Option 2: ask us</h2>
    <p>If you cannot log in, write to <a className="link" href={`mailto:${EMAIL}`}>{EMAIL}</a> from your registered email, or tell your instructor. Give your name, your college, and your email address or mobile number. We will delete your data within 7 days.</p>
    <p>What is deleted: your name, contact detail, trade, year, exam answers, scores and warning records. Nothing is kept afterwards.</p>
    <p><Link className="link" href="/privacy">Read the Privacy Policy</Link></p>
  </section></main>;
}
