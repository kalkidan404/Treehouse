import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, MessageSquare, Menu, X, User, ChevronDown, LogOut, BookOpen, ClipboardList } from 'lucide-react';
import { clsx } from 'clsx';
import { BrandLogo } from './BrandLogo';
import { Avatar } from '../ui/Avatar';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { NotificationBell } from './NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../constants';

const NAV_LINKS = [
  { to: ROUTES.EXPLORE,   label: 'Explore' },
  { to: ROUTES.COMMUNITY, label: 'Community' },
  { to: ROUTES.CLUBS,     label: 'Book Clubs' },
];

interface SiteHeaderProps {
  /** Callback to open the AuthModal for guest-gating — reserved for future use */
  onAuthRequest?: () => void; // eslint-disable-line @typescript-eslint/no-unused-vars
}

export function SiteHeader({ onAuthRequest: _onAuthRequest }: SiteHeaderProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close user menu on outside click
  useEffect(() => {
    if (!userMenuOpen) return;
    function close(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [userMenuOpen]);

  // Close mobile nav on route change
  useEffect(() => { setMobileOpen(false); }, []);

  function handleSearchClick() {
    navigate(ROUTES.EXPLORE);
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    clsx(
      'text-sm font-medium transition-colors hover:text-[var(--primary)]',
      isActive ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
    );

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* ── Left: brand + desktop nav ── */}
          <div className="flex items-center gap-8">
            <BrandLogo />
            <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6">
              {NAV_LINKS.map(({ to, label }) => (
                <NavLink key={to} to={to} className={navLinkClass}>
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* ── Right: actions ── */}
          <div className="flex items-center gap-1">
            {/* Search icon */}
            <button
              onClick={handleSearchClick}
              aria-label="Search books"
              className="hidden sm:flex items-center justify-center w-9 h-9 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors"
            >
              <Search size={17} aria-hidden="true" />
            </button>

            {/* Theme switcher */}
            <ThemeSwitcher />

            {/* Guest actions */}
            {!user && (
              <div className="hidden sm:flex items-center gap-2 ml-2">
                <Link
                  to={ROUTES.LOGIN}
                  className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors px-2 py-1"
                >
                  Log in
                </Link>
                <Link
                  to={ROUTES.REGISTER}
                  className="btn-primary text-sm h-8 px-4 rounded inline-flex items-center"
                >
                  Join the library
                </Link>
              </div>
            )}

            {/* Authenticated actions */}
            {user && (
              <>
                {/* Messages */}
                <Link
                  to={ROUTES.MESSAGES}
                  aria-label="Messages"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors"
                >
                  <MessageSquare size={17} aria-hidden="true" />
                </Link>

                <NotificationBell />

                {/* Avatar menu */}
                <div ref={userMenuRef} className="relative ml-1">
                  <button
                    onClick={() => setUserMenuOpen((v) => !v)}
                    aria-label="Your account"
                    aria-expanded={userMenuOpen}
                    aria-haspopup="menu"
                    className="hidden sm:flex items-center gap-1.5 h-9 pl-1 pr-2 rounded-md hover:bg-[var(--surface-elevated)] transition-colors"
                  >
                    <Avatar
                      src={user.avatarUrl}
                      alt={user.displayName}
                      size="sm"
                    />
                    <ChevronDown size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  {userMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Account menu"
                      className={clsx(
                        'absolute right-0 top-full mt-1 w-52 z-50',
                        'bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-xl shadow-xl',
                        'py-1 overflow-hidden'
                      )}
                    >
                      <div className="px-3 py-2 border-b border-[var(--border)]">
                        <p className="text-sm font-medium text-[var(--text-main)] truncate">{user.displayName}</p>
                        <p className="text-xs text-[var(--text-muted)] truncate">@{user.username}</p>
                      </div>
                      <UserMenuItem to={ROUTES.SHELF}             icon={BookOpen}        label="My Shelf" onClick={() => setUserMenuOpen(false)} />
                      <UserMenuItem to={ROUTES.REQUESTS}          icon={ClipboardList}   label="My Requests" onClick={() => setUserMenuOpen(false)} />
                      <UserMenuItem to={ROUTES.PROFILE(user.username)} icon={User}       label="Profile" onClick={() => setUserMenuOpen(false)} />
                      <UserMenuItem to={ROUTES.SETTINGS}          icon={User}            label="Settings" onClick={() => setUserMenuOpen(false)} />
                      <div className="border-t border-[var(--border)] mt-1 pt-1">
                        <UserLogoutItem onLogout={() => setUserMenuOpen(false)} />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="md:hidden flex items-center justify-center w-9 h-9 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors ml-1"
            >
              {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {/* ── Mobile nav drawer ── */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1 mb-4">
            {NAV_LINKS.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-md text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors"
              >
                {label}
              </Link>
            ))}
            <button
              onClick={() => { setMobileOpen(false); handleSearchClick(); }}
              className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors text-left"
            >
              <Search size={15} aria-hidden="true" /> Search
            </button>
            {user && (
              <>
                <Link to={ROUTES.MESSAGES} onClick={() => setMobileOpen(false)} className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors">
                  <MessageSquare size={15} aria-hidden="true" /> Messages
                </Link>
                <NotificationBell mobile onNavigate={() => setMobileOpen(false)} />
              </>
            )}
          </nav>

          {!user && (
            <div className="flex flex-col gap-2 pt-3 border-t border-[var(--border)]">
              <Link
                to={ROUTES.LOGIN}
                onClick={() => setMobileOpen(false)}
                className="btn-outline text-sm h-10 px-5 rounded-md inline-flex items-center justify-center"
              >
                Log in
              </Link>
              <Link
                to={ROUTES.REGISTER}
                onClick={() => setMobileOpen(false)}
                className="btn-primary text-sm h-10 px-5 rounded-md inline-flex items-center justify-center"
              >
                Join the library
              </Link>
            </div>
          )}

          {user && (
            <div className="pt-3 border-t border-[var(--border)] flex flex-col gap-1">
              <div className="flex items-center gap-2 px-3 py-2 mb-1">
                <Avatar src={user.avatarUrl} alt={user.displayName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">{user.displayName}</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">@{user.username}</p>
                </div>
              </div>
              <Link to={ROUTES.SHELF}    onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-md text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors">My Shelf</Link>
              <Link to={ROUTES.REQUESTS} onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-md text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors">My Requests</Link>
              <Link to={ROUTES.PROFILE(user.username)} onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-md text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors">Profile</Link>
              <Link to={ROUTES.SETTINGS} onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-md text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors">Settings</Link>
              <UserLogoutItem onLogout={() => setMobileOpen(false)} mobile />
            </div>
          )}
        </div>
      )}
    </header>
  );
}

// UserMenuItem — uses lucide-react's LucideIcon type directly to avoid prop narrowing conflicts
import type { LucideIcon } from 'lucide-react';

function UserMenuItem({
  to,
  icon: Icon,
  label,
  onClick,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <Link
      to={to}
      role="menuitem"
      onClick={onClick}
      className="flex items-center gap-2.5 px-3 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface)] transition-colors"
    >
      <Icon size={14} aria-hidden="true" />
      {label}
    </Link>
  );
}

function UserLogoutItem({ onLogout, mobile }: { onLogout: () => void; mobile?: boolean }) {
  const { clearSession } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await import('../../lib/axios').then(({ apiClient }) =>
        apiClient.post('/auth/logout')
      );
    } catch {
      // best-effort
    }
    clearSession();
    onLogout();
    navigate(ROUTES.HOME);
  }

  return (
    <button
      role="menuitem"
      onClick={handleLogout}
      className={clsx(
        'flex items-center gap-2.5 w-full text-sm text-[var(--text-muted)] hover:text-[var(--error-text)] transition-colors',
        mobile
          ? 'px-3 py-2 rounded-md hover:bg-[var(--surface-elevated)]'
          : 'px-3 py-2 hover:bg-[var(--surface)]'
      )}
    >
      <LogOut size={14} aria-hidden="true" />
      Log out
    </button>
  );
}
