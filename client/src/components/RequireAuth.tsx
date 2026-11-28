import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getCurrentUser } from '../services/api';
import { appBrand } from '../config/branding';

export function RequireAuth() {
  const location = useLocation();
  const auth = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  if (auth.isPending) {
    return <div className="auth-loading" role="status">Checking your session…</div>;
  }

  if (auth.isError && axios.isAxiosError(auth.error) && auth.error.response?.status === 401) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (auth.isError) {
    return (
      <div className="auth-loading" role="alert">
        <p>{appBrand.displayName} couldn’t verify your session. Check that the API is running.</p>
        <button className="secondary-button" onClick={() => void auth.refetch()}>Try again</button>
      </div>
    );
  }

  return <Outlet />;
}
