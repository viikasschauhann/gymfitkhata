import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { MembersPage } from './pages/MembersPage';
import { MemberFormPage } from './pages/MemberFormPage';
import { MemberDetailsPage } from './pages/MemberDetailsPage';
import { HelpPage } from './pages/HelpPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { RecordPaymentPage } from './pages/RecordPaymentPage';
import { PaymentDetailsPage } from './pages/PaymentDetailsPage';
import { DuePaymentsPage } from './pages/DuePaymentsPage';
import { RequireAuth } from './components/RequireAuth';

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    path: '/',
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'members', element: <MembersPage /> },
          { path: 'members/new', element: <MemberFormPage /> },
          { path: 'members/:memberId', element: <MemberDetailsPage /> },
          { path: 'members/:memberId/edit', element: <MemberFormPage /> },
          { path: 'payments', element: <PaymentsPage /> },
          { path: 'payments/new', element: <RecordPaymentPage /> },
          { path: 'payments/:paymentId', element: <PaymentDetailsPage /> },
          { path: 'due-payments', element: <DuePaymentsPage /> },
          { path: 'help', element: <HelpPage /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
