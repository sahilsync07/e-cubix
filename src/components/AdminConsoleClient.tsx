'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ImageAlias, Plant, PublicUser, SubRole, UserRole } from '@/lib/types';
import { AppHeader } from './AppHeader';

interface AdminConsoleClientProps {
  currentUser: PublicUser;
  initialPlants: Plant[];
}

interface DailyCodeData {
  todayIst: string;
  todayCode: string;
  upcoming: { date: string; code: string }[];
  dailyCodeRequiredGlobally: boolean;
}

interface ImageKitData {
  catalogCount: number;
  lastImageKitSyncAt: string | null;
  aliases: ImageAlias[];
  unmatchedActiveItems: {
    code: string;
    rawColor: string;
    color: string;
    category: string;
    totalQty: number;
  }[];
}

interface MirrorData {
  mode: string;
  githubConfigured: boolean;
  githubRepo: string | null;
  stockRowsCount: number;
  settings: {
    lastGitHubMirrorAt: string | null;
    lastGitHubMirrorError: string | null;
    lastGitHubCommitSha: string | null;
  };
}

export function AdminConsoleClient({ currentUser, initialPlants }: AdminConsoleClientProps) {
  const [activeTab, setActiveTab] = useState<'security' | 'users' | 'imagekit' | 'mirror'>('security');
  const [plants] = useState<Plant[]>(initialPlants);
  const [dailyData, setDailyData] = useState<DailyCodeData | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [ikData, setIkData] = useState<ImageKitData | null>(null);
  const [mirrorData, setMirrorData] = useState<MirrorData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add/Edit user form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uName, setUName] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRole, setURole] = useState<UserRole>('distributor');
  const [uSubRole, setUSubRole] = useState<SubRole>('distributor');
  const [uPin, setUPin] = useState('');
  const [uActive, setUActive] = useState(true);
  const [uRequireDaily, setURequireDaily] = useState(true);
  const [uPlants, setUPlants] = useState<string[]>([]);

  // Alias form state
  const [aliasCode, setAliasCode] = useState('');
  const [aliasColor, setAliasColor] = useState('');
  const [aliasUrl, setAliasUrl] = useState('');
  const [aliasNote, setAliasNote] = useState('');

  const showToast = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const loadAll = useCallback(async () => {
    const [dRes, uRes, iRes, mRes] = await Promise.all([
      fetch('/api/admin/daily-code', { cache: 'no-store' }),
      fetch('/api/admin/users', { cache: 'no-store' }),
      fetch('/api/admin/imagekit', { cache: 'no-store' }),
      fetch('/api/admin/mirror', { cache: 'no-store' }),
    ]);
    if (dRes.ok) setDailyData((await dRes.json()) as DailyCodeData);
    if (uRes.ok) setUsers(((await uRes.json()) as { users: PublicUser[] }).users);
    if (iRes.ok) setIkData((await iRes.json()) as ImageKitData);
    if (mRes.ok) setMirrorData((await mRes.json()) as MirrorData);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function resetUserForm() {
    setEditingId(null);
    setUName('');
    setUPhone('');
    setURole('distributor');
    setUSubRole('distributor');
    setUPin('');
    setUActive(true);
    setURequireDaily(true);
    setUPlants([]);
  }

  function startEditUser(u: PublicUser) {
    setEditingId(u.id);
    setUName(u.name);
    setUPhone(u.phone);
    setURole(u.role);
    setUSubRole(u.subRole);
    setUPin('');
    setUActive(u.isActive);
    setURequireDaily(u.requireDailyCode);
    setUPlants(u.plants.map((p) => p.plantId));
    setActiveTab('users');
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          name: uName,
          phone: uPhone,
          role: uRole,
          subRole: uRole === 'distributor' ? 'distributor' : uSubRole,
          pin: uPin || undefined,
          isActive: uActive,
          requireDailyCode: uRequireDaily,
          plants:
            uRole === 'distributor'
              ? []
              : uPlants.map((pid) => ({
                  plantId: pid,
                  canUpload: uSubRole === 'plant_head' || uRole === 'super_admin',
                })),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error || 'Failed to save user');
        return;
      }
      showToast(editingId ? 'User updated' : 'User added to whitelist');
      resetUserForm();
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeUser(u: PublicUser) {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        subRole: u.subRole,
        revokeSessions: true,
      }),
    });
    if (res.ok) {
      showToast(`Revoked active sessions for ${u.name}`);
      await loadAll();
    }
  }

  async function toggleGlobalDailyCode(next: boolean) {
    const res = await fetch('/api/admin/daily-code', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dailyCodeRequiredGlobally: next }),
    });
    if (res.ok) {
      showToast(next ? 'Daily 2FA code enabled' : 'Daily 2FA code paused (PIN only)');
      await loadAll();
    }
  }

  async function handleImageKitSync() {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/imagekit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      });
      const data = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) showToast(data.error || 'ImageKit sync failed');
      else {
        showToast(`Synced ${data.count} files from ImageKit`);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAlias(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/imagekit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_alias',
          normCode: aliasCode,
          normColor: aliasColor,
          imageUrl: aliasUrl,
          note: aliasNote,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error || 'Failed to save alias');
        return;
      }
      showToast('Alias linked & applied to live stock');
      setAliasCode('');
      setAliasColor('');
      setAliasUrl('');
      setAliasNote('');
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleMirrorAction(action: 'push' | 'restore') {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        error?: string;
        commitSha?: string;
        restoredCount?: number;
      };
      if (!res.ok) {
        showToast(data.error || `Mirror ${action} failed`);
        return;
      }
      showToast(
        action === 'push'
          ? `Mirrored to GitHub (${data.commitSha?.slice(0, 7)})`
          : `Restored ${data.restoredCount} rows from GitHub`,
      );
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  const plantNameMap = new Map(plants.map((p) => [p.id, p.name]));

  return (
    <div className="app">
      <AppHeader user={currentUser} subtitle={`${currentUser.name} · Super Admin Console`} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 className="serif-title" style={{ fontSize: 26 }}>
            Super Admin Console
          </h1>
          <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            Daily 365-day 2FA codes, plant/distributor whitelist, ImageKit auto-linking & GitHub mirror.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href="/upload" className="btn-light">
            Upload Portal
          </Link>
          <Link href="/" className="btn-light">
            <ArrowLeft size={15} /> Storefront
          </Link>
        </div>
      </div>

      {/* Console Tabs */}
      <div className="chip-row" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={`chip ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          <KeyRound size={14} /> Access Code
        </button>
        <button
          type="button"
          className={`chip ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          <Users size={14} /> Whitelist & Plants ({users.length})
        </button>
        <button
          type="button"
          className={`chip ${activeTab === 'imagekit' ? 'active' : ''}`}
          onClick={() => setActiveTab('imagekit')}
        >
          <ImageIcon size={14} /> ImageKit Linker
        </button>
        <button
          type="button"
          className={`chip ${activeTab === 'mirror' ? 'active' : ''}`}
          onClick={() => setActiveTab('mirror')}
        >
          <Database size={14} /> DB & GitHub Mirror
        </button>
      </div>

      {/* TAB 1: DAILY 2FA CODE */}
      {activeTab === 'security' && dailyData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-secondary)', fontWeight: 500 }}>
                ACCESS CODE ({dailyData.todayIst})
              </div>
              <div className="serif-title" style={{ fontSize: 44, letterSpacing: '0.1em', marginTop: 4 }}>
                {dailyData.todayCode}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                Share this code only with approved users logging in today. Rotates automatically at 00:00 IST.
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn-dark"
                onClick={() => {
                  void navigator.clipboard.writeText(dailyData.todayCode);
                  showToast('Copied Code');
                }}
              >
                <Copy size={15} /> Copy Code
              </button>
              <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={dailyData.dailyCodeRequiredGlobally}
                  onChange={(e) => void toggleGlobalDailyCode(e.target.checked)}
                />
                Require Code at Login
              </label>
            </div>
          </div>

          <div className="panel">
            <h2 className="serif-title" style={{ fontSize: 19, marginBottom: 12 }}>
              7-Day Rotating Schedule Preview
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>IST Date</th>
                    <th>Code</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyData.upcoming.map((row, i) => (
                    <tr key={row.date}>
                      <td>{row.date}</td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 14 }}>
                        {row.code}
                      </td>
                      <td>
                        {i === 0 ? (
                          <span className="badge-pill badge-ok">Active Today</span>
                        ) : (
                          <span className="badge-pill badge-muted">Scheduled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WHITELIST USERS */}
      {activeTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form className="panel" onSubmit={handleSaveUser} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="serif-title" style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserPlus size={18} />
                {editingId ? 'Edit Whitelisted User' : 'Add Distributor / Admin / Executive'}
              </h2>
              {editingId && (
                <button type="button" className="btn-light" onClick={resetUserForm}>
                  Cancel Edit
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              <div>
                <label className="field-label">Full Name</label>
                <input
                  className="input-box"
                  placeholder="e.g. Rajesh Traders"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Mobile Number (10 digits)</label>
                <input
                  className="input-box"
                  placeholder="9876543210"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Role</label>
                <select
                  className="select-box"
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                >
                  <option value="distributor">Distributor (Buyer)</option>
                  <option value="admin">Admin (Plant Head / Executive)</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              {uRole === 'admin' && (
                <div>
                  <label className="field-label">Admin Type</label>
                  <select
                    className="select-box"
                    value={uSubRole}
                    onChange={(e) => setUSubRole(e.target.value as SubRole)}
                  >
                    <option value="plant_head">Plant Head (Can Upload JSON)</option>
                    <option value="executive">Executive (View & Orders)</option>
                  </select>
                </div>
              )}
              <div>
                <label className="field-label">
                  {editingId ? 'New PIN / Password (leave blank to keep)' : 'Assigned PIN / Password'}
                </label>
                <input
                  className="input-box"
                  type="text"
                  placeholder="Min 4 chars"
                  value={uPin}
                  onChange={(e) => setUPin(e.target.value)}
                  required={!editingId}
                />
              </div>
            </div>

            {uRole === 'admin' && (
              <div>
                <label className="field-label">Assigned Plants</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {plants.map((p) => {
                    const checked = uPlants.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`chip ${checked ? 'active' : ''}`}
                        style={{ cursor: 'pointer' }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          style={{ display: 'none' }}
                          onChange={() =>
                            setUPlants((prev) =>
                              checked ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                            )
                          }
                        />
                        {checked && <Check size={13} />} {p.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={uActive} onChange={(e) => setUActive(e.target.checked)} />
                Active Account
              </label>
              <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={uRequireDaily}
                  onChange={(e) => setURequireDaily(e.target.checked)}
                />
                Require Code
              </label>
              <button type="submit" className="btn-dark" style={{ marginLeft: 'auto' }} disabled={busy}>
                {editingId ? 'Save Changes' : 'Add to Whitelist'}
              </button>
            </div>
          </form>

          <div className="panel">
            <h2 className="serif-title" style={{ fontSize: 19, marginBottom: 12 }}>
              Whitelisted Directory ({users.length})
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Role</th>
                    <th>Assigned Plants</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td style={{ fontWeight: 600 }}>{u.name}</td>
                      <td>{u.phone}</td>
                      <td>
                        <span className="badge-pill badge-muted">
                          {u.role === 'admin' ? `${u.role} (${u.subRole})` : u.role}
                        </span>
                      </td>
                      <td>
                        {u.role === 'super_admin'
                          ? 'All Plants'
                          : u.plants.length > 0
                            ? u.plants.map((p) => plantNameMap.get(p.plantId) || p.plantId).join(', ')
                            : '—'}
                      </td>
                      <td>
                        {u.isActive ? (
                          <span className="badge-pill badge-ok">Active</span>
                        ) : (
                          <span className="badge-pill badge-danger">Suspended</span>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-light"
                          style={{ padding: '5px 10px', fontSize: 11.5 }}
                          onClick={() => startEditUser(u)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-light"
                          style={{ padding: '5px 10px', fontSize: 11.5 }}
                          onClick={() => void handleRevokeUser(u)}
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: IMAGEKIT LINKER */}
      {activeTab === 'imagekit' && ikData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 className="serif-title" style={{ fontSize: 21 }}>
                ImageKit Catalog Index (`sbesfskil`)
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                {ikData.catalogCount.toLocaleString()} indexed files · Last live sync:{' '}
                {ikData.lastImageKitSyncAt
                  ? new Date(ikData.lastImageKitSyncAt).toLocaleString()
                  : 'Seeded from 2,012 active photos'}
              </p>
            </div>
            <button
              type="button"
              className="btn-dark"
              onClick={() => void handleImageKitSync()}
              disabled={busy}
            >
              <RefreshCw size={15} /> Sync ImageKit /cubix
            </button>
          </div>

          <form className="panel" onSubmit={handleSaveAlias} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="serif-title" style={{ fontSize: 18 }}>
              Map Manual ImageKit Alias
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <input
                className="input-box"
                placeholder="Article Code (e.g. 24140)"
                value={aliasCode}
                onChange={(e) => setAliasCode(e.target.value)}
                required
              />
              <input
                className="input-box"
                placeholder="Color (e.g. grape)"
                value={aliasColor}
                onChange={(e) => setAliasColor(e.target.value)}
                required
              />
              <input
                className="input-box"
                placeholder="https://ik.imagekit.io/sbesfskil/cubix/..."
                value={aliasUrl}
                onChange={(e) => setAliasUrl(e.target.value)}
                required
              />
              <input
                className="input-box"
                placeholder="Optional note"
                value={aliasNote}
                onChange={(e) => setAliasNote(e.target.value)}
              />
            </div>
            <div>
              <button type="submit" className="btn-dark" disabled={busy}>
                Save Alias & Link Live Stock
              </button>
            </div>
          </form>

          {ikData.unmatchedActiveItems.length > 0 && (
            <div className="panel">
              <h3 className="serif-title" style={{ fontSize: 18, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={17} color="#92400E" /> Active Stock Missing ImageKit Photos ({ikData.unmatchedActiveItems.length})
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Normalized Color</th>
                      <th>Tally Raw Color</th>
                      <th>Category</th>
                      <th>Total Qty</th>
                      <th>Quick Fill</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ikData.unmatchedActiveItems.map((m) => (
                      <tr key={`${m.code}-${m.color}`}>
                        <td style={{ fontWeight: 600 }}>{m.code}</td>
                        <td>{m.color}</td>
                        <td>{m.rawColor}</td>
                        <td>{m.category}</td>
                        <td>{m.totalQty}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-light"
                            style={{ padding: '4px 10px', fontSize: 11.5 }}
                            onClick={() => {
                              setAliasCode(m.code);
                              setAliasColor(m.color);
                              setAliasUrl(`https://ik.imagekit.io/sbesfskil/cubix/${m.code}-${m.color.replace(/\s+/g, '-')}.jpg`);
                            }}
                          >
                            Prefill Alias
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DB & GITHUB MIRROR */}
      {activeTab === 'mirror' && mirrorData && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="serif-title" style={{ fontSize: 21 }}>
              Dual-Database & GitHub Mirror Status
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
              Primary Engine: <strong>{mirrorData.mode.toUpperCase()}</strong> · Live Stock Rows:{' '}
              <strong>{mirrorData.stockRowsCount}</strong>
            </p>
          </div>

          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 18 }}>
                {mirrorData.githubConfigured ? 'Connected' : 'Not Configured'}
              </div>
              <div className="stat-lbl">GitHub Mirror ({mirrorData.githubRepo || 'Set GITHUB_MIRROR_REPO'})</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 16 }}>
                {mirrorData.settings.lastGitHubCommitSha
                  ? mirrorData.settings.lastGitHubCommitSha.slice(0, 10)
                  : '—'}
              </div>
              <div className="stat-lbl">Last Mirror Commit SHA</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 14 }}>
                {mirrorData.settings.lastGitHubMirrorAt
                  ? new Date(mirrorData.settings.lastGitHubMirrorAt).toLocaleString()
                  : 'Never'}
              </div>
              <div className="stat-lbl">Last Synced At</div>
            </div>
          </div>

          {mirrorData.settings.lastGitHubMirrorError && (
            <div className="badge-pill badge-danger" style={{ borderRadius: 12, padding: '10px 14px' }}>
              Last Error: {mirrorData.settings.lastGitHubMirrorError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-dark"
              onClick={() => void handleMirrorAction('push')}
              disabled={busy}
            >
              Push Snapshot to GitHub Mirror
            </button>
            <button
              type="button"
              className="btn-light"
              onClick={() => void handleMirrorAction('restore')}
              disabled={busy}
            >
              Restore DB from GitHub Mirror
            </button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
