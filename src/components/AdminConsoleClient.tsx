'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  X,
} from 'lucide-react';
import type { ImageAlias, Plant, PublicUser, SubRole, UserRole } from '@/lib/types';
import { AppHeader, formatRoleLabel } from './AppHeader';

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

interface AdminConsoleClientProps {
  currentUser: PublicUser;
  initialPlants: Plant[];
  initialDailyData: DailyCodeData;
  initialUsers: PublicUser[];
  initialIkData: ImageKitData;
  initialMirrorData: MirrorData;
}

export function AdminConsoleClient({
  currentUser,
  initialPlants,
  initialDailyData,
  initialUsers,
  initialIkData,
  initialMirrorData,
}: AdminConsoleClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'security' | 'users' | 'imagekit' | 'mirror'>('security');
  const [plants] = useState<Plant[]>(initialPlants);
  const [dailyData, setDailyData] = useState<DailyCodeData>(initialDailyData);
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);
  const [ikData, setIkData] = useState<ImageKitData>(initialIkData);
  const [mirrorData, setMirrorData] = useState<MirrorData>(initialMirrorData);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Per-action loading states so every button shows crisp immediate feedback
  const [navHomePending, setNavHomePending] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null);
  const [togglingDailyCode, setTogglingDailyCode] = useState(false);
  const [syncingIk, setSyncingIk] = useState(false);
  const [savingAlias, setSavingAlias] = useState(false);
  const [mirrorActionBusy, setMirrorActionBusy] = useState<'push' | 'restore' | null>(null);

  // Add/Edit user modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uName, setUName] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRole, setURole] = useState<UserRole>('admin');
  const [uSubRole, setUSubRole] = useState<SubRole>('plant_head');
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
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!userModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingUser) {
        setUserModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [userModalOpen, savingUser]);

  const refreshUsers = useCallback(async () => {
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    if (res.ok) setUsers(((await res.json()) as { users: PublicUser[] }).users);
  }, []);

  const refreshDaily = useCallback(async () => {
    const res = await fetch('/api/admin/daily-code', { cache: 'no-store' });
    if (res.ok) setDailyData((await res.json()) as DailyCodeData);
  }, []);

  const refreshImageKit = useCallback(async () => {
    const res = await fetch('/api/admin/imagekit', { cache: 'no-store' });
    if (res.ok) setIkData((await res.json()) as ImageKitData);
  }, []);

  const refreshMirror = useCallback(async () => {
    const res = await fetch('/api/admin/mirror', { cache: 'no-store' });
    if (res.ok) setMirrorData((await res.json()) as MirrorData);
  }, []);

  function resetUserForm() {
    setEditingId(null);
    setUName('');
    setUPhone('');
    setURole('admin');
    setUSubRole('plant_head');
    setUPin('');
    setUActive(true);
    setURequireDaily(true);
    setUPlants([]);
  }

  function handleRoleChange(nextRole: UserRole) {
    setURole(nextRole);
    if (nextRole === 'distributor') {
      setUSubRole('distributor');
      setUPlants([]);
    } else if (nextRole === 'admin') {
      setUSubRole((prev) => (prev === 'executive' ? 'executive' : 'plant_head'));
    } else {
      setUSubRole('executive');
    }
  }

  function openAddUserModal() {
    resetUserForm();
    setUserModalOpen(true);
  }

  function startEditUser(u: PublicUser) {
    setEditingId(u.id);
    setUName(u.name);
    setUPhone(u.phone);
    setURole(u.role);
    setUSubRole(u.role === 'admin' ? u.subRole : u.role === 'distributor' ? 'distributor' : 'executive');
    setUPin('');
    setUActive(u.isActive);
    setURequireDaily(u.requireDailyCode);
    setUPlants(u.plants.map((p) => p.plantId));
    setActiveTab('users');
    setUserModalOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (uRole === 'admin' && uSubRole === 'plant_head' && uPlants.length === 0) {
      showToast('Select at least one plant for stock upload access.');
      return;
    }

    setSavingUser(true);
    try {
      const effectiveSubRole: SubRole =
        uRole === 'distributor' ? 'distributor' : uRole === 'super_admin' ? 'executive' : uSubRole;

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          name: uName,
          phone: uPhone,
          role: uRole,
          subRole: effectiveSubRole,
          pin: uPin || undefined,
          isActive: uActive,
          requireDailyCode: uRequireDaily,
          plants:
            uRole === 'admin'
              ? uPlants.map((pid) => ({
                  plantId: pid,
                  canUpload: effectiveSubRole === 'plant_head',
                }))
              : [],
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error || 'Failed to save user');
        return;
      }
      showToast(editingId ? 'User updated' : 'User added to whitelist');
      resetUserForm();
      setUserModalOpen(false);
      await refreshUsers();
    } catch {
      showToast('Network error while saving user');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleRevokeUser(u: PublicUser) {
    setRevokingUserId(u.id);
    try {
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
        await refreshUsers();
      } else {
        showToast('Failed to revoke sessions');
      }
    } finally {
      setRevokingUserId(null);
    }
  }

  async function toggleGlobalDailyCode(next: boolean) {
    setTogglingDailyCode(true);
    try {
      const res = await fetch('/api/admin/daily-code', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dailyCodeRequiredGlobally: next }),
      });
      if (res.ok) {
        showToast(next ? 'Daily access code enabled' : 'Daily access code paused (password only)');
        await refreshDaily();
      } else {
        showToast('Failed to update setting');
      }
    } finally {
      setTogglingDailyCode(false);
    }
  }

  async function handleImageKitSync() {
    setSyncingIk(true);
    try {
      const res = await fetch('/api/admin/imagekit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      });
      const data = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) showToast(data.error || 'ImageKit sync failed');
      else {
        showToast(`Synced ${data.count?.toLocaleString()} files from ImageKit`);
        await refreshImageKit();
      }
    } finally {
      setSyncingIk(false);
    }
  }

  async function handleSaveAlias(e: React.FormEvent) {
    e.preventDefault();
    setSavingAlias(true);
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
      await refreshImageKit();
    } finally {
      setSavingAlias(false);
    }
  }

  async function handleMirrorAction(action: 'push' | 'restore') {
    setMirrorActionBusy(action);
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
      await refreshMirror();
    } finally {
      setMirrorActionBusy(null);
    }
  }

  const plantNameMap = new Map(plants.map((p) => [p.id, p.name]));

  return (
    <div className="app">
      {navHomePending && <div className="nav-progress-bar" role="progressbar" aria-label="Opening catalog" />}
      <AppHeader user={currentUser} />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 14,
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div>
          <h1 className="serif-title" style={{ fontSize: 26 }}>
            Admin Console
          </h1>
          <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            Access codes, user whitelist, plant upload permissions, and ImageKit sync.
          </p>
        </div>
        <button
          type="button"
          className="btn-light"
          disabled={navHomePending}
          onClick={() => {
            setNavHomePending(true);
            router.push('/');
          }}
        >
          {navHomePending ? <span className="btn-spinner" /> : <ArrowLeft size={15} />}
          Catalog
        </button>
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
          <Users size={14} /> Users &amp; Plants ({users.length})
        </button>
        <button
          type="button"
          className={`chip ${activeTab === 'imagekit' ? 'active' : ''}`}
          onClick={() => setActiveTab('imagekit')}
        >
          <ImageIcon size={14} /> ImageKit ({ikData.catalogCount.toLocaleString()})
        </button>
        <button
          type="button"
          className={`chip ${activeTab === 'mirror' ? 'active' : ''}`}
          onClick={() => setActiveTab('mirror')}
        >
          <Database size={14} /> Backup &amp; Sync
        </button>
      </div>

      {/* TAB 1: DAILY ACCESS CODE */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            className="panel"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-secondary)', fontWeight: 500 }}>
                TODAY&apos;S ACCESS CODE ({dailyData.todayIst})
              </div>
              <div className="serif-title" style={{ fontSize: 44, letterSpacing: '0.1em', marginTop: 4 }}>
                {dailyData.todayCode}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                Rotates automatically at midnight IST. Required only for users with &ldquo;Require Code&rdquo; enabled.
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn-dark"
                onClick={() => {
                  void navigator.clipboard.writeText(dailyData.todayCode);
                  setCopiedCode(true);
                  showToast('Copied access code');
                  setTimeout(() => setCopiedCode(false), 1800);
                }}
              >
                {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                {copiedCode ? 'Copied' : 'Copy Code'}
              </button>
              <label
                style={{
                  fontSize: 12.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: togglingDailyCode ? 'wait' : 'pointer',
                  opacity: togglingDailyCode ? 0.65 : 1,
                }}
              >
                <input
                  type="checkbox"
                  checked={dailyData.dailyCodeRequiredGlobally}
                  disabled={togglingDailyCode}
                  onChange={(e) => void toggleGlobalDailyCode(e.target.checked)}
                />
                {togglingDailyCode ? 'Updating...' : 'Require Code at Login'}
              </label>
            </div>
          </div>

          <div className="panel">
            <h2 className="serif-title" style={{ fontSize: 19, marginBottom: 12 }}>
              7-Day Schedule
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
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 14 }}>{row.code}</td>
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
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <h2 className="serif-title" style={{ fontSize: 20 }}>
                Users ({users.length})
              </h2>
              <button type="button" className="btn-dark" onClick={openAddUserModal}>
                <UserPlus size={15} /> Add User
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Mobile</th>
                    <th>Role</th>
                    <th>Stock Upload / Plants</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isRevoking = revokingUserId === u.id;
                    return (
                      <tr key={u.id}>
                        <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{u.name}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{u.phone}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className="badge-pill badge-muted" style={{ whiteSpace: 'nowrap' }}>
                            {formatRoleLabel(u.role, u.subRole)}
                          </span>
                        </td>
                        <td>
                          {u.role === 'super_admin'
                            ? 'All 7 Plants (Upload)'
                            : u.plants.length > 0
                              ? `${u.plants.map((p) => plantNameMap.get(p.plantId) || p.plantId).join(', ')} (${u.plants.some((p) => p.canUpload) ? 'Upload' : 'View'})`
                              : '—'}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {u.isActive ? (
                            <span className="badge-pill badge-ok" style={{ whiteSpace: 'nowrap' }}>Active</span>
                          ) : (
                            <span className="badge-pill badge-danger" style={{ whiteSpace: 'nowrap' }}>Suspended</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn-light"
                              style={{ padding: '5px 10px', fontSize: 11.5 }}
                              onClick={() => startEditUser(u)}
                              disabled={isRevoking}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-light"
                              style={{ padding: '5px 10px', fontSize: 11.5 }}
                              onClick={() => void handleRevokeUser(u)}
                              disabled={isRevoking}
                            >
                              {isRevoking && <span className="btn-spinner" />}
                              {isRevoking ? 'Revoking...' : 'Revoke'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: IMAGEKIT LINKER */}
      {activeTab === 'imagekit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            className="panel"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <h2 className="serif-title" style={{ fontSize: 21 }}>
                ImageKit Catalog Index (sbesfskil)
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                {ikData.catalogCount.toLocaleString()} indexed files · Last live sync:{' '}
                {ikData.lastImageKitSyncAt
                  ? new Date(ikData.lastImageKitSyncAt).toLocaleString()
                  : 'Not synced yet'}
              </p>
            </div>
            <button
              type="button"
              className="btn-dark"
              onClick={() => void handleImageKitSync()}
              disabled={syncingIk}
            >
              <RefreshCw size={15} className={syncingIk ? 'animate-spin' : ''} />
              {syncingIk ? 'Syncing...' : 'Sync ImageKit /cubix'}
            </button>
          </div>

          <form className="panel" onSubmit={handleSaveAlias} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="serif-title" style={{ fontSize: 18 }}>
              Map Manual Photo Alias
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <input
                className="input-box"
                placeholder="Article code (e.g. 24140)"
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
                placeholder="ImageKit URL"
                value={aliasUrl}
                onChange={(e) => setAliasUrl(e.target.value)}
                required
              />
              <input
                className="input-box"
                placeholder="Note (optional)"
                value={aliasNote}
                onChange={(e) => setAliasNote(e.target.value)}
              />
            </div>
            <div>
              <button type="submit" className="btn-dark" disabled={savingAlias}>
                {savingAlias && <span className="btn-spinner" />}
                {savingAlias ? 'Saving...' : 'Save Alias & Link Live Stock'}
              </button>
            </div>
          </form>

          {ikData.unmatchedActiveItems.length > 0 && (
            <div className="panel">
              <h3
                className="serif-title"
                style={{ fontSize: 18, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <ShieldAlert size={17} color="#92400E" /> Active Stock Missing Photos ({ikData.unmatchedActiveItems.length})
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Color</th>
                      <th>Tally Raw Color</th>
                      <th>Category</th>
                      <th>Qty</th>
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
                              setAliasUrl(
                                `https://ik.imagekit.io/sbesfskil/cubix/${m.code}-${m.color.replace(/\s+/g, '-')}.jpg`,
                              );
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
      {activeTab === 'mirror' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="serif-title" style={{ fontSize: 21 }}>
              Database &amp; Backup Mirror
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
              Database: <strong>{mirrorData.mode.toUpperCase()}</strong> · Live Stock Rows:{' '}
              <strong>{mirrorData.stockRowsCount}</strong>
            </p>
          </div>

          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 18 }}>
                {mirrorData.githubConfigured ? 'Connected' : 'Not Configured'}
              </div>
              <div className="stat-lbl">GitHub Backup {mirrorData.githubRepo ? `(${mirrorData.githubRepo})` : ''}</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 16 }}>
                {mirrorData.settings.lastGitHubCommitSha
                  ? mirrorData.settings.lastGitHubCommitSha.slice(0, 10)
                  : '—'}
              </div>
              <div className="stat-lbl">Last Backup Commit</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ fontSize: 14 }}>
                {mirrorData.settings.lastGitHubMirrorAt
                  ? new Date(mirrorData.settings.lastGitHubMirrorAt).toLocaleString()
                  : 'Never'}
              </div>
              <div className="stat-lbl">Last Synced</div>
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
              disabled={mirrorActionBusy !== null}
            >
              {mirrorActionBusy === 'push' && <span className="btn-spinner" />}
              {mirrorActionBusy === 'push' ? 'Pushing...' : 'Push Snapshot to Backup'}
            </button>
            <button
              type="button"
              className="btn-light"
              onClick={() => void handleMirrorAction('restore')}
              disabled={mirrorActionBusy !== null}
            >
              {mirrorActionBusy === 'restore' && <span className="btn-spinner" />}
              {mirrorActionBusy === 'restore' ? 'Restoring...' : 'Restore from Backup'}
            </button>
          </div>
        </div>
      )}

      {userModalOpen && (
        <div
          className="modal-bg"
          onClick={() => {
            if (!savingUser) setUserModalOpen(false);
          }}
        >
          <form
            className="modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560, padding: '22px 20px' }}
            onSubmit={handleSaveUser}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <h2 id="user-modal-title" className="serif-title" style={{ fontSize: 22, display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserPlus size={19} />
                {editingId ? 'Edit User' : 'Add User'}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setUserModalOpen(false)}
                disabled={savingUser}
                aria-label="Close user dialog"
              >
                <X size={17} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              <div>
                <label className="field-label">Full Name</label>
                <input
                  className="input-box"
                  placeholder="e.g. Fawas Sir"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="field-label">Mobile Number</label>
                <input
                  className="input-box"
                  placeholder="10-digit mobile number"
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
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                >
                  <option value="distributor">Distributor</option>
                  <option value="admin">Admin</option>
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
                    <option value="plant_head">Plant Head (Upload Stock)</option>
                    <option value="executive">Executive (View Only)</option>
                  </select>
                </div>
              )}
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="field-label">
                  {editingId ? 'New Password (optional)' : 'Password'}
                </label>
                <input
                  className="input-box"
                  type="text"
                  placeholder={editingId ? 'Leave blank to keep current password' : 'Min 4 characters'}
                  value={uPin}
                  onChange={(e) => setUPin(e.target.value)}
                  required={!editingId}
                />
              </div>
            </div>

            {uRole === 'admin' && (
              <div
                style={{
                  background: '#F8F9FB',
                  border: '1px solid var(--border)',
                  borderRadius: 16,
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div className="field-label" style={{ marginBottom: 2 }}>
                      {uSubRole === 'plant_head'
                        ? 'Plants Allowed to Upload Stock (select one or more)'
                        : 'Assigned Plants (view & orders only)'}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                      {uSubRole === 'plant_head'
                        ? `${uPlants.length} of ${plants.length} selected — user can upload TallyPrime JSON stock for these plant(s).`
                        : `${uPlants.length} of ${plants.length} selected — read-only plant access.`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-light"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setUPlants(plants.map((p) => p.id))}
                    >
                      Select All
                    </button>
                    {uPlants.length > 0 && (
                      <button
                        type="button"
                        className="btn-light"
                        style={{ padding: '4px 10px', fontSize: 11.5 }}
                        onClick={() => setUPlants([])}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {plants.map((p) => {
                    const checked = uPlants.includes(p.id);
                    return (
                      <label key={p.id} className={`chip ${checked ? 'active' : ''}`} style={{ cursor: 'pointer' }}>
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
                        <span className="checkbox-indicator">{checked && <Check size={11} strokeWidth={3} />}</span>
                        {p.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={uActive} onChange={(e) => setUActive(e.target.checked)} />
                Active Account
              </label>
              <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={uRequireDaily}
                  onChange={(e) => setURequireDaily(e.target.checked)}
                />
                Require Code at Login
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn-light"
                onClick={() => setUserModalOpen(false)}
                disabled={savingUser}
              >
                Cancel
              </button>
              <button type="submit" className="btn-dark" disabled={savingUser}>
                {savingUser && <span className="btn-spinner" />}
                {savingUser ? 'Saving...' : editingId ? 'Save Changes' : 'Add User'}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
