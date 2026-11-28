import { ArrowRight, BookOpen, CircleHelp, CreditCard, KeyRound, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { appBrand } from '../config/branding';

const questions = [
  {
    question: 'Are the dashboard figures real member and payment data?',
    answer: 'Yes. Dashboard counts, collections, dues, and upcoming membership renewals are loaded from the database. If they do not load, check that the API is running and the database is ready. Dashboard date calculations use Indian Standard Time.',
  },
  {
    question: 'How much does each membership plan cost?',
    answer: 'There are two plans: monthly at ₹700, or three months for ₹2,000 paid in full at the start. The three-month price covers the full term; it is not charged together with monthly fees and cannot be paid in installments.',
  },
  {
    question: 'What happens if a member pays only part of a monthly fee?',
    answer: 'The unpaid amount remains due against that original billing period and carries forward. For example, a ₹500 payment toward ₹700 leaves ₹200 outstanding. Monthly payments are applied to the oldest outstanding periods first.',
  },
  {
    question: 'Does paying late change the member’s renewal date?',
    answer: 'No. Renewal dates stay anchored to the membership schedule, even when payment arrives late. They are not recalculated from the day money was received.',
  },
  {
    question: 'Can a new plan start while the member has old dues?',
    answer: 'No. Any earlier outstanding dues must be cleared before starting or renewing either plan. The old dues remain tied to their original billing periods and are separate from the ₹2,000 three-month price.',
  },
  {
    question: 'How do I reset my admin password?',
    answer: `On the sign-in page, choose “Forgot password?” and enter the admin email. If it matches an admin account, ${appBrand.displayName} sends a one-time reset link that expires after 30 minutes. The response is intentionally the same for unknown email addresses.`,
  },
  {
    question: 'How do I start a member’s plan and record the joining payment?',
    answer: 'Open the member profile and use Membership plan. Choose Monthly and record up to ₹700 (partial payment is allowed), or choose Three-month and record the full ₹2,000 at once. If no monthly money has been collected yet, you can start the schedule without a receipt and record payment later when a fee is due.',
  },
  {
    question: 'Can I use Record payment for a three-month plan?',
    answer: 'No. The ₹2,000 payment is recorded atomically as part of starting or renewing the three-month plan. This prevents the plan payment from being mistaken for a monthly fee or counted twice.',
  },
];

export function HelpPage() {
  return (
    <div className="help-page">
      <header className="section-header help-heading">
        <div>
          <span className="eyebrow">{appBrand.displayName.toUpperCase()} GUIDE</span>
          <h1>Help &amp; support</h1>
          <p>Quick answers about your workspace, memberships, and account.</p>
        </div>
        <div className="help-heading-icon" aria-hidden="true"><CircleHelp size={23} /></div>
      </header>

      <section className="help-reference" aria-labelledby="quick-reference-title">
        <div className="help-section-title"><BookOpen size={18} /><div><h2 id="quick-reference-title">Quick reference</h2><p>The current {appBrand.displayName} rules at a glance</p></div></div>
        <div className="help-reference-grid">
          <article className="help-reference-card"><span className="help-card-icon"><CreditCard size={18} /></span><div><h3>Monthly</h3><strong>₹700 / month</strong><p>Partial payments are allowed; any balance stays due on its original period.</p></div></article>
          <article className="help-reference-card"><span className="help-card-icon"><BookOpen size={18} /></span><div><h3>Three months</h3><strong>₹2,000 paid upfront</strong><p>Covers three months with no monthly charges during that term.</p></div></article>
          <article className="help-reference-card"><span className="help-card-icon"><Users size={18} /></span><div><h3>Before a new term</h3><strong>Clear old dues first</strong><p>Earlier unpaid balances must be settled before starting or renewing a plan.</p></div></article>
        </div>
      </section>

      <section className="help-faq-section" aria-labelledby="faq-title">
        <div className="help-section-title"><CircleHelp size={18} /><div><h2 id="faq-title">Frequently asked questions</h2><p>Select a question to see the answer</p></div></div>
        <div className="help-faq-list">
          {questions.map(({ question, answer }) => (
            <details className="help-faq-item" key={question}>
              <summary>{question}<span className="help-faq-plus" aria-hidden="true">+</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <aside className="help-account-note"><KeyRound size={17} /><p><strong>Account access issue?</strong> You can start recovery from the sign-in page.</p><Link to="/forgot-password">Reset password <ArrowRight size={15} /></Link></aside>
    </div>
  );
}
