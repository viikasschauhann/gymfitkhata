import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthFrame } from '../components/AuthFrame';
import { apiErrorMessage } from '../utils/apiError';
import { login } from '../services/api';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const passwordWasReset = (location.state as { passwordReset?: boolean } | null)?.passwordReset;
  const currentUser = queryClient.getQueryData(['auth', 'me']);
  const mutation = useMutation({
    mutationFn: login,
    onSuccess: (user) => {
      queryClient.setQueryData(['auth', 'me'], user);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      navigate(destination?.startsWith('/') && !destination.startsWith('//') ? destination : '/', { replace: true });
    },
  });

  if (currentUser) return <Navigate to="/" replace />;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ email: email.trim(), password });
  }

  return (
    <AuthFrame>
      <div className="auth-form-wrap">
        <div className="auth-icon"><LockKeyhole size={20} /></div>
        <p className="auth-eyebrow">ADMIN PORTAL</p>
        <h1>Welcome back</h1>
        <p className="auth-description">Sign in to manage your gym workspace.</p>
        {passwordWasReset && <p className="success-panel compact" role="status">Password updated. Sign in with your new password.</p>}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={191} />
          </div>
          <div className="login-field">
            <div className="field-label-row"><label htmlFor="password">Password</label><Link to="/forgot-password">Forgot password?</Link></div>
            <div className="password-input-wrap">
              <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={128} />
              <button className="password-visibility-button" type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
          </div>
          {mutation.isError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'Unable to sign in. Check that the API is running and try again.')}</p>}
          <button className="login-button" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? <><span className="login-spinner" /> Signing in…</> : <>Sign in <ArrowRight size={17} /></>}
          </button>
        </form>
        <div className="auth-footnote"><LockKeyhole size={13} /> Administrator access only</div>
      </div>
    </AuthFrame>
  );
}
