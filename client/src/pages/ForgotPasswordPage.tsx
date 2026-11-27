import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthFrame } from '../components/AuthFrame';
import { apiErrorMessage } from '../utils/apiError';
import { requestPasswordReset } from '../services/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const mutation = useMutation({ mutationFn: requestPasswordReset });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(email.trim());
  }

  return (
    <AuthFrame>
      <div className="auth-form-wrap">
        <div className="auth-icon"><MailCheck size={20} /></div>
        <p className="auth-eyebrow">ACCOUNT RECOVERY</p>
        <h1>Reset your password</h1>
        {mutation.isSuccess ? (
          <div className="success-panel" role="status">
            <strong>Check your inbox</strong>
            <p>If an admin account matches <b>{email}</b>, reset instructions will be sent. The same message is shown for security whether or not the account exists.</p>
          </div>
        ) : (
          <>
            <p className="auth-description">Enter your admin email and we’ll send a secure password reset link if the account exists.</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="login-field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={191} /></div>
              {mutation.isError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'Could not request a reset link. Please try again.')}</p>}
              <button className="login-button" type="submit" disabled={mutation.isPending}>{mutation.isPending ? <><span className="login-spinner" /> Sending…</> : <>Send reset link <MailCheck size={17} /></>}</button>
            </form>
          </>
        )}
        <Link className="back-link" to="/login"><ArrowLeft size={15} /> Back to sign in</Link>
      </div>
    </AuthFrame>
  );
}
