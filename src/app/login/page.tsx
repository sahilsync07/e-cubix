'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Lock, Phone } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [dailyCode, setDailyCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin, dailyCode }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { role: string };
      };
      if (!res.ok) {
        setError(data.error || 'Login failed');
        setLoading(false);
        return;
      }

      if (data.user?.role === 'super_admin') router.push('/admin');
      else if (data.user?.role === 'admin') router.push('/upload');
      else router.push('/');
      router.refresh();
    } catch {
      setError('Network error while signing in.');
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
      }}
    >
      <div className="panel" style={{ width: '100%', maxWidth: 410, padding: '28px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <img
            src="/cubix-logo.png"
            alt="Cubix"
            style={{ height: 48, width: 'auto', margin: '0 auto', display: 'block' }}
          />
        </div>

        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="field-label" htmlFor="phone">
              Mobile Number
            </label>
            <div style={{ position: 'relative' }}>
              <Phone
                size={15}
                style={{
                  position: 'absolute',
                  left: 13,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
              <input
                id="phone"
                type="tel"
                inputMode="numeric"
                className="input-box"
                style={{ paddingLeft: 38 }}
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="pin">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={15}
                style={{
                  position: 'absolute',
                  left: 13,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
              <input
                id="pin"
                type="password"
                className="input-box"
                style={{ paddingLeft: 38 }}
                placeholder="Enter password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="dailyCode">
              Code
            </label>
            <div style={{ position: 'relative' }}>
              <KeyRound
                size={15}
                style={{
                  position: 'absolute',
                  left: 13,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
              <input
                id="dailyCode"
                type="text"
                inputMode="numeric"
                className="input-box"
                style={{ paddingLeft: 38 }}
                placeholder="Enter code"
                value={dailyCode}
                onChange={(e) => setDailyCode(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div className="badge-pill badge-danger" style={{ borderRadius: 12, padding: '10px 12px' }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn-dark" style={{ width: '100%', marginTop: 4 }} disabled={loading}>
            {loading && <span className="btn-spinner" />}
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
