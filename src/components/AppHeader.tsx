'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Home, LogOut, ShieldCheck, ShoppingBag, Upload } from 'lucide-react';
import type { PublicUser } from '@/lib/types';

interface AppHeaderProps {
  user: PublicUser;
  subtitle?: string;
  onBagClick?: () => void;
  bagCount?: number;
}

export function formatRoleLabel(role: PublicUser['role'], subRole?: PublicUser['subRole']): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'distributor') return 'Distributor';
  if (subRole === 'executive') return 'Executive';
  return 'Plant Head';
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppHeader({ user, onBagClick, bagCount = 0 }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const canUpload =
    user.role === 'super_admin' ||
    (user.role === 'admin' && user.plants.some((p) => p.canUpload));

  useEffect(() => {
    setNavTarget(null);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    router.prefetch('/');
    if (canUpload) router.prefetch('/upload');
    if (user.role === 'super_admin') router.prefetch('/admin');
  }, [router, canUpload, user.role]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  function navigateWithLoader(href: string) {
    setMenuOpen(false);
    if (pathname === href || navTarget || loggingOut) return;
    setNavTarget(href);
    router.push(href);
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/session', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }

  const roleLabel = formatRoleLabel(user.role, user.subRole);
  const isNavigating = Boolean(navTarget) || loggingOut;
  const uploadPlantCount =
    user.role === 'super_admin'
      ? 7
      : user.plants.filter((p) => p.canUpload).length;

  return (
    <>
      {isNavigating && <div className="nav-progress-bar" role="progressbar" aria-label="Loading page" />}
      <header className="app-header">
        <button
          type="button"
          className="brand"
          onClick={() => navigateWithLoader('/')}
          style={{ border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', padding: 0 }}
          aria-label="Go to Live Stock Catalog"
        >
          <img
            src="/cubix-logo.png"
            alt="Cubix"
            style={{ height: 38, width: 'auto', objectFit: 'contain' }}
          />
        </button>

        <div className="header-actions">
          {canUpload && (
            <button
              type="button"
              className={`icon-btn ${pathname === '/upload' ? 'active-nav' : ''}`}
              onClick={() => navigateWithLoader('/upload')}
              disabled={isNavigating}
              title="Upload Plant Stock"
              aria-label="Upload Plant Stock"
            >
              {navTarget === '/upload' ? <span className="btn-spinner" /> : <Upload size={17} strokeWidth={1.8} />}
            </button>
          )}

          {user.role === 'super_admin' && (
            <button
              type="button"
              className={`icon-btn ${pathname === '/admin' ? 'active-nav' : ''}`}
              onClick={() => navigateWithLoader('/admin')}
              disabled={isNavigating}
              title="Admin Console"
              aria-label="Admin Console"
            >
              {navTarget === '/admin' ? (
                <span className="btn-spinner" />
              ) : (
                <ShieldCheck size={18} strokeWidth={1.8} />
              )}
            </button>
          )}

          {onBagClick && (
            <button
              type="button"
              className="icon-btn"
              onClick={onBagClick}
              disabled={isNavigating}
              title="Open Order Bag"
              aria-label="Open Order Bag"
            >
              <ShoppingBag size={18} strokeWidth={1.7} />
              {bagCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -2,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 99,
                    background: '#111',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 600,
                    display: 'grid',
                    placeItems: 'center',
                    padding: '0 4px',
                  }}
                >
                  {bagCount}
                </span>
              )}
            </button>
          )}

          <div className="profile-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="profile-btn"
              onClick={() => setMenuOpen((o) => !o)}
              disabled={isNavigating}
              title={`${user.name} · Profile`}
              aria-label="Open profile menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              {loggingOut ? <span className="btn-spinner" /> : getUserInitials(user.name)}
            </button>

            {menuOpen && (
              <div className="profile-dropdown" role="menu">
                <div className="profile-summary">
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>{user.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{user.phone}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    <span className="badge-pill badge-muted" style={{ whiteSpace: 'nowrap' }}>
                      {roleLabel}
                    </span>
                    {uploadPlantCount > 0 && (
                      <span className="badge-pill badge-ok" style={{ whiteSpace: 'nowrap' }}>
                        {user.role === 'super_admin'
                          ? 'All 7 plants'
                          : `${uploadPlantCount} upload plant${uploadPlantCount === 1 ? '' : 's'}`}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  className="profile-menu-item"
                  onClick={() => navigateWithLoader('/')}
                  disabled={pathname === '/'}
                >
                  <Home size={16} />
                  <span>Catalog</span>
                </button>

                {canUpload && (
                  <button
                    type="button"
                    role="menuitem"
                    className="profile-menu-item"
                    onClick={() => navigateWithLoader('/upload')}
                    disabled={pathname === '/upload'}
                  >
                    <Upload size={16} />
                    <span>Upload Stock</span>
                  </button>
                )}

                {user.role === 'super_admin' && (
                  <button
                    type="button"
                    role="menuitem"
                    className="profile-menu-item"
                    onClick={() => navigateWithLoader('/admin')}
                    disabled={pathname === '/admin'}
                  >
                    <ShieldCheck size={16} />
                    <span>Admin Console</span>
                  </button>
                )}

                <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />

                <button
                  type="button"
                  role="menuitem"
                  className="profile-menu-item danger"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                >
                  {loggingOut ? <span className="btn-spinner" /> : <LogOut size={16} />}
                  <span>{loggingOut ? 'Signing out...' : 'Sign Out'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
