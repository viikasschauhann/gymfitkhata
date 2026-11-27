import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthFrame } from '../components/AuthFrame';
import { apiErrorMessage } from '../utils/apiError';
import { resetPassword } from '../services/api';

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';
  const mutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: () => navigate('/login', { replace: true, state: { passwordReset: true } }),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) return;
    mutation.mutate({ token, password });
  }

  return (
    <AuthFrame>
      <div className="auth-form-wrap">
        <div className="auth-icon"><KeyRound size={20} /></div>
        <p className="auth-eyebrow">ACCOUNT RECOVERY</p>
        <h1>Choose a new password</h1>
        {!token ? <div className="form-error" role="alert">This reset link is incomplete. Request a new one to continue.</div> : (
          <>
            <p className="auth-description">Use at least 10 characters. Your other active sessions will be signed out.</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="login-field"><label htmlFor="password">New password</label><div className="password-input-wrap"><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={10} maxLength={128} /><button className="password-visibility-button" type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide new password' : 'Show new password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
              <div className="login-field"><label htmlFor="confirmation">Confirm new password</label><div className="password-input-wrap"><input id="confirmation" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required minLength={10} maxLength={128} /><button className="password-visibility-button" type="button" onClick={() => setShowConfirmation((shown) => !shown)} aria-label={showConfirmation ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmation}>{showConfirmation ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
              {password && confirmation && password !== confirmation && <p className="form-error" role="alert">The passwords do not match.</p>}
              {mutation.isError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'This reset link may be invalid or expired. Request a new one.')}</p>}
              <button className="login-button" type="submit" disabled={mutation.isPending || password !== confirmation}>{mutation.isPending ? <><span className="login-spinner" /> Updating…</> : <>Update password <KeyRound size={17} /></>}</button>
            </form>
          </>
        )}
        <Link className="back-link" to="/forgot-password"><ArrowLeft size={15} /> Request another link</Link>
      </div>
    </AuthFrame>
  );
}
