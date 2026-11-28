import type { ReactNode } from 'react';
import { Activity, Dumbbell, ShieldCheck } from 'lucide-react';
import { appBrand } from '../config/branding';

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-frame">
        <aside className="auth-showcase" aria-label={appBrand.displayName}>
          <a className="auth-brand auth-brand-light" href="/login">
            <span className="brand-mark"><Activity size={20} strokeWidth={2.8} /></span>
            <span>{appBrand.name}</span>
          </a>
          <div className="auth-showcase-copy">
            <span className="auth-kicker"><Dumbbell size={14} /> YOUR GYM, IN GOOD SHAPE</span>
            <h2>Make every membership count.</h2>
            <p>A clearer view of your members, renewals, and daily collections starts here.</p>
          </div>
          <div className="auth-showcase-note"><ShieldCheck size={17} /><span>Private, secure admin access</span></div>
          <div className="auth-decoration" aria-hidden="true" />
        </aside>
        <div className="auth-panel">
          <a className="auth-mobile-brand auth-brand" href="/login">
            <span className="brand-mark"><Activity size={19} strokeWidth={2.8} /></span><span>{appBrand.name}</span>
          </a>
          {children}
          <p className="auth-panel-footer">{appBrand.displayName} Admin <span aria-hidden="true">·</span> Secure access</p>
        </div>
      </section>
    </main>
  );
}
