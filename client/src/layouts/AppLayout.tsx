import { Link, NavLink, Outlet } from 'react-router-dom';
import { Activity, CircleHelp, ChevronDown, LayoutDashboard, LogOut, ReceiptIndianRupee, Users, Wallet } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser, logout } from '../services/api';
import { appBrand } from '../config/branding';

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/payments', label: 'Payments', icon: ReceiptIndianRupee },
  { to: '/due-payments', label: 'Due payments', icon: Wallet },
];
const helpItem = { to: '/help', label: 'Help & support', icon: CircleHelp, end: false };

export function AppLayout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const currentUser = useQuery({ queryKey: ['auth', 'me'], queryFn: getCurrentUser, retry: false });
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label={`${appBrand.displayName} home`}>
          <span className="brand-mark"><Activity size={20} strokeWidth={2.8} /></span>
          <span>{appBrand.name}</span>
        </Link>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation" className="side-nav">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon size={18} /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <NavLink to={helpItem.to} className={({ isActive }) => `nav-link support-nav-link${isActive ? ' active' : ''}`}>
          <CircleHelp size={18} /> <span>{helpItem.label}</span>
        </NavLink>
        <div className="sidebar-account-label"><span className="avatar">GT</span><span>Admin workspace</span></div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><Activity size={18} /></span> {appBrand.name}</div>
          <div className="topbar-right">
            <details className="account-menu">
              <summary className="account-trigger" aria-label="Open account menu">
                <span className="avatar small-avatar">{currentUser.data?.email?.slice(0, 1).toUpperCase() ?? 'A'}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </summary>
              <div className="account-popover">
                <span className="account-email" title={currentUser.data?.email}>{currentUser.data?.email ?? 'Admin account'}</span>
                <button className="account-signout" onClick={() => logoutMutation.mutate()} disabled={logoutMutation.isPending}>
                  <LogOut size={16} /><span>{logoutMutation.isPending ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </div>
            </details>
          </div>
        </header>
        <main className="page-content"><Outlet /></main>
      </div>
      <nav aria-label="Main navigation" className="bottom-nav">
        {[...navItems, helpItem].map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `bottom-nav-link${isActive ? ' active' : ''}`}>
            <Icon size={21} aria-hidden="true" /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
