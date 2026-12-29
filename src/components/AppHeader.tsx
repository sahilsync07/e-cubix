'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, ShieldCheck, ShoppingBag, Upload } from 'lucide-react';
import type { PublicUser } from '@/lib/types';

interface AppHeaderProps {
  user: PublicUser;
  subtitle?: string;
  onBagClick?: () => void;
  bagCount?: number;
}

export function AppHeader({ user, subtitle, onBagClick, bagCount = 0 }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();

  const canUpload =
    user.role === 'super_admin' ||
    (user.role === 'admin' && user.plants.some((p) => p.canUpload));

  async function handleLogout() {
    await fetch('/api/auth/session', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="app-header">
      <Link href="/" className="brand">
        <img
          src="/cubix-logo.png"
          alt="Cubix"
          style={{ height: 38, width: 'auto', objectFit: 'contain' }}
        />
        <div className="brand-meta">
          <span className="brand-sub">
            {subtitle || `${user.name} · ${user.role.replace('_', ' ').toUpperCase()}`}
          </span>
        </div>
      </Link>

      <div className="header-actions">
        {canUpload && (
          <Link
            href="/upload"
            className={`icon-btn ${pathname === '/upload' ? 'active-nav' : ''}`}
            title="Upload Plant JSON"
            aria-label="Upload Plant JSON"
          >
            <Upload size={17} strokeWidth={1.8} />
          </Link>
        )}

        {user.role === 'super_admin' && (
          <Link
            href="/admin"
            className={`icon-btn ${pathname === '/admin' ? 'active-nav' : ''}`}
            title="Super Admin Console"
            aria-label="Super Admin Console"
          >
            <ShieldCheck size={18} strokeWidth={1.8} />
          </Link>
        )}

        {onBagClick && (
          <button
            type="button"
            className="icon-btn"
            onClick={onBagClick}
            title="Open Bag"
            aria-label="Open Bag"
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
          onClick={handleLogout}
          title="Sign Out"
          aria-label="Sign Out"
        >
          <LogOut size={17} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}
