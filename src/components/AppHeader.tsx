'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, ShieldCheck, ShoppingBag, Upload } from 'lucide-react';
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

export function AppHeader({ user, subtitle, onBagClick, bagCount = 0 }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const canUpload =
    user.role === 'super_admin' ||
    (user.role === 'admin' && user.plants.some((p) => p.canUpload));

  useEffect(() => {
    setNavTarget(null);
  }, [pathname]);

  useEffect(() => {
    router.prefetch('/');
    if (canUpload) router.prefetch('/upload');
    if (user.role === 'super_admin') router.prefetch('/admin');
  }, [router, canUpload, user.role]);

  function navigateWithLoader(href: string) {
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

  const displaySubtitle = subtitle || `${user.name} · ${formatRoleLabel(user.role, user.subRole)}`;
  const isNavigating = Boolean(navTarget) || loggingOut;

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
          <div className="brand-meta">
            <span className="brand-sub">{displaySubtitle}</span>
          </div>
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

          <button
            type="button"
            className="icon-btn"
            onClick={() => void handleLogout()}
            disabled={isNavigating}
            title="Sign Out"
            aria-label="Sign Out"
          >
            {loggingOut ? <span className="btn-spinner" /> : <LogOut size={17} strokeWidth={1.8} />}
          </button>
        </div>
      </header>
    </>
  );
}
