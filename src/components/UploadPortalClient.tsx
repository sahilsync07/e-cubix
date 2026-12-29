'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, FileJson, History, RotateCcw, Upload } from 'lucide-react';
import { COLOR_HEX } from '@/lib/constants';
import { decodeAndParseStockJsonBytes } from '@/lib/tally/decode-json-bytes';
import type { Plant, PublicUser, UploadPreviewResult } from '@/lib/types';
import { AppHeader } from './AppHeader';

interface UploadSummaryRow {
  id: string;
  plantId: string;
  uploadedByName: string;
  fileName: string;
  sourceFormat: string;
  totalRows: number;
  inStockRows: number;
  matchedImages: number;
  unmatchedImages: number;
  githubCommitSha?: string | null;
  status: string;
  createdAt: string;
}

interface UploadPortalClientProps {
  user: PublicUser;
  uploadablePlants: Plant[];
  initialUploads: UploadSummaryRow[];
}

export function UploadPortalClient({
  user,
  uploadablePlants,
  initialUploads,
}: UploadPortalClientProps) {
  const [selectedPlantId, setSelectedPlantId] = useState(uploadablePlants[0]?.id || '');
  const [fileName, setFileName] = useState<string>('');
  const [rawJson, setRawJson] = useState<unknown>(null);
  const [preview, setPreview] = useState<UploadPreviewResult | null>(null);
  const [uploads, setUploads] = useState<UploadSummaryRow[]>(initialUploads);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [onlyMissingImg, setOnlyMissingImg] = useState(false);

  const plantNameMap = new Map(uploadablePlants.map((p) => [p.id, p.name]));

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setError(null);
    setSuccessMsg(null);
    setPreview(null);
    setFileName(file.name);

    try {
      const buf = await file.arrayBuffer();
      const parsed = decodeAndParseStockJsonBytes(buf);
      setRawJson(parsed);
      setLoadingPreview(true);

      const res = await fetch('/api/stock/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plantId: selectedPlantId, rawJson: parsed }),
      });
      const data = (await res.json()) as UploadPreviewResult & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to parse JSON');
      } else {
        setPreview(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON file');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handlePublish() {
    if (!rawJson || !selectedPlantId) return;
    setPublishing(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/stock/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plantId: selectedPlantId,
          fileName: fileName || 'StkGrpSum.json',
          rawJson,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        upload?: UploadSummaryRow;
        mirror?: { ok: boolean; commitSha?: string; error?: string };
      };

      if (!res.ok) {
        setError(data.error || 'Publish failed');
        return;
      }

      const plantLabel = plantNameMap.get(selectedPlantId) || selectedPlantId;
      const mirrorNote = data.mirror?.ok
        ? ` Mirrored to GitHub (${data.mirror.commitSha?.slice(0, 7)}).`
        : '';
      setSuccessMsg(`Published ${plantLabel} live stock!${mirrorNote}`);
      setPreview(null);
      setRawJson(null);
      setFileName('');

      const listRes = await fetch('/api/stock/uploads');
      if (listRes.ok) {
        const listData = (await listRes.json()) as { uploads: UploadSummaryRow[] };
        setUploads(listData.uploads);
      }
    } catch {
      setError('Network error while publishing.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleRollback(uploadId: string) {
    setError(null);
    setSuccessMsg(null);
    const res = await fetch('/api/stock/uploads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'rollback', uploadId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || 'Rollback failed');
      return;
    }
    setSuccessMsg('Rolled back plant stock to selected snapshot.');
    const listRes = await fetch('/api/stock/uploads');
    if (listRes.ok) {
      const listData = (await listRes.json()) as { uploads: UploadSummaryRow[] };
      setUploads(listData.uploads);
    }
  }

  const displayedPreviewRows = preview
    ? preview.items.filter((i) => (onlyMissingImg ? i.imageUrl === null : true)).slice(0, 120)
    : [];

  return (
    <div className="app">
      <AppHeader user={user} subtitle={`${user.name} · Plant Stock JSON Portal`} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 className="serif-title" style={{ fontSize: 26 }}>
            Plant Stock Upload
          </h1>
          <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            Upload TallyPrime <code>StkGrpSum.json</code> or flat JSON. Only the selected plant&apos;s stock updates.
          </p>
        </div>
        <Link href="/" className="btn-light">
          <ArrowLeft size={15} /> View Live Catalog
        </Link>
      </div>

      {uploadablePlants.length === 0 ? (
        <div className="panel">
          <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
            Your account does not have upload access assigned to any plant yet. Contact Super Admin.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Step 1: Select Plant & File */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <label className="field-label" htmlFor="plantSelect">
                  Select Plant / Brand Unit
                </label>
                <select
                  id="plantSelect"
                  className="select-box"
                  value={selectedPlantId}
                  onChange={(e) => {
                    setSelectedPlantId(e.target.value);
                    setPreview(null);
                  }}
                >
                  {uploadablePlants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.headName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="field-label">Upload TallyPrime JSON File</label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    padding: '11px 16px',
                    borderRadius: 14,
                    border: '1.5px dashed #cbd5e1',
                    background: '#fff',
                    cursor: 'pointer',
                    fontSize: 13.5,
                    fontWeight: 500,
                  }}
                >
                  <FileJson size={17} />
                  <span>{fileName ? fileName : 'Choose StkGrpSum.json or .json'}</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {loadingPreview && (
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                Parsing JSON & auto-linking against ImageKit `/cubix` catalog...
              </div>
            )}

            {error && (
              <div className="badge-pill badge-danger" style={{ borderRadius: 12, padding: '10px 14px' }}>
                {error}
              </div>
            )}

            {successMsg && (
              <div className="badge-pill badge-ok" style={{ borderRadius: 12, padding: '10px 14px' }}>
                <CheckCircle2 size={15} /> {successMsg}
              </div>
            )}
          </div>

          {/* Step 2: Dry-Run Preview */}
          {preview && (
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h2 className="serif-title" style={{ fontSize: 21 }}>
                    Dry-Run Preview ({plantNameMap.get(preview.plantId) || preview.plantId})
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    Detected format: <code>{preview.sourceFormat}</code>. Review ImageKit auto-links before publishing.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-dark"
                  onClick={() => void handlePublish()}
                  disabled={publishing}
                >
                  <Upload size={15} />
                  {publishing ? 'Publishing...' : 'Confirm & Publish Live'}
                </button>
              </div>

              <div className="stat-grid">
                <div className="stat-card">
                  <div className="stat-val">{preview.validRows}</div>
                  <div className="stat-lbl">Parsed Rows (of {preview.totalRows})</div>
                </div>
                <div className="stat-card">
                  <div className="stat-val">{preview.inStockRows}</div>
                  <div className="stat-lbl">In Stock (qty &gt; 0)</div>
                </div>
                <div className="stat-card">
                  <div className="stat-val" style={{ color: '#065F46' }}>{preview.matchedImages}</div>
                  <div className="stat-lbl">ImageKit Auto-Linked</div>
                </div>
                <div className="stat-card">
                  <div className="stat-val" style={{ color: preview.unmatchedImages > 0 ? '#92400E' : '#111' }}>
                    {preview.unmatchedImages}
                  </div>
                  <div className="stat-lbl">Missing Image (Placeholder Card)</div>
                </div>
              </div>

              {preview.inStockRows === 0 && (
                <div className="badge-pill badge-warn" style={{ borderRadius: 12, padding: '10px 14px' }}>
                  All rows currently have qty = 0 (e.g., TallyPrime exported without closing quantities). Publishing will mark 0 in-stock styles for this plant until quantities are exported.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                  Showing {displayedPreviewRows.length} preview rows
                </span>
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={onlyMissingImg}
                    onChange={(e) => setOnlyMissingImg(e.target.checked)}
                  />
                  Show only missing images
                </label>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Photo</th>
                      <th>Code</th>
                      <th>Color (Tally → Linked)</th>
                      <th>Size</th>
                      <th>Category</th>
                      <th>MRP</th>
                      <th>Qty</th>
                      <th>ImageKit Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedPreviewRows.map((item, idx) => (
                      <tr key={`${item.code}-${item.color}-${item.sizeRange}-${idx}`}>
                        <td>
                          {item.imageUrl ? (
                            <img
                              src={`${item.imageUrl}?tr=w-90,f-webp,q-70`}
                              alt={item.code}
                              style={{ width: 38, height: 46, borderRadius: 8, objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 38,
                                height: 46,
                                borderRadius: 8,
                                background: COLOR_HEX[item.color] || '#e5e7eb',
                                border: '1px solid #cbd5e1',
                              }}
                            />
                          )}
                        </td>
                        <td style={{ fontWeight: 600 }}>{item.code}</td>
                        <td>
                          <span style={{ textTransform: 'capitalize' }}>{item.color}</span>
                          {item.rawColor.toLowerCase() !== item.color.toLowerCase() && (
                            <span style={{ color: 'var(--ink-muted)', fontSize: 11 }}>
                              {' '}
                              (from {item.rawColor})
                            </span>
                          )}
                        </td>
                        <td>{item.sizeRange || '—'}</td>
                        <td>{item.category}</td>
                        <td>{item.mrp !== null ? `₹${item.mrp}` : '—'}</td>
                        <td style={{ fontWeight: 600 }}>
                          {item.qty} {item.unit.toLowerCase()}
                        </td>
                        <td>
                          {item.matchType === 'none' ? (
                            <span className="badge-pill badge-warn">Placeholder</span>
                          ) : (
                            <span className="badge-pill badge-ok">{item.matchType}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 3: Upload History & Rollback */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <History size={17} />
              <h2 className="serif-title" style={{ fontSize: 20 }}>
                Recent Plant Uploads & Rollback
              </h2>
            </div>

            {uploads.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>No uploads published yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Plant</th>
                      <th>Uploaded By</th>
                      <th>File</th>
                      <th>In Stock / Total</th>
                      <th>ImageKit Linked</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploads.map((u) => (
                      <tr key={u.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {new Date(u.createdAt).toLocaleString()}
                        </td>
                        <td style={{ fontWeight: 600 }}>{plantNameMap.get(u.plantId) || u.plantId}</td>
                        <td>{u.uploadedByName}</td>
                        <td>{u.fileName}</td>
                        <td>
                          {u.inStockRows} / {u.totalRows}
                        </td>
                        <td>
                          {u.matchedImages} linked · {u.unmatchedImages} missing
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-light"
                            style={{ padding: '6px 12px', fontSize: 11.5 }}
                            onClick={() => void handleRollback(u.id)}
                          >
                            <RotateCcw size={13} /> Restore
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
