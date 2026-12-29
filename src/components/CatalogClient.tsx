'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Heart, Home, RefreshCw, Search, ShoppingBag, SlidersHorizontal, Upload, X } from 'lucide-react';
import { CATEGORIES, COLOR_HEX } from '@/lib/constants';
import type { AggregatedCatalogItem, CategoryName, Plant, PublicUser } from '@/lib/types';
import { AppHeader } from './AppHeader';

interface CatalogClientProps {
  user: PublicUser;
  initialItems: AggregatedCatalogItem[];
  initialPlants: Plant[];
  initialSource: string;
}

type SortOption = 'newest' | 'qty_desc' | 'qty_asc' | 'price_asc' | 'price_desc' | 'code_asc';

const PAGE_SIZE = 48;
const thumbUrl = (url: string) => `${url}?tr=w-420,f-webp,q-80`;
const hiResUrl = (url: string) => `${url}?tr=w-900,q-85`;

export function CatalogClient({
  user,
  initialItems,
  initialPlants,
  initialSource,
}: CatalogClientProps) {
  const [items, setItems] = useState<AggregatedCatalogItem[]>(initialItems);
  const [plants, setPlants] = useState<Plant[]>(initialPlants);
  const [source, setSource] = useState(initialSource);
  const [tab, setTab] = useState<'home' | 'saved' | 'bag'>('home');
  const [activeCat, setActiveCat] = useState<CategoryName>('All');
  const [selectedPlantId, setSelectedPlantId] = useState<string>('all');
  const [includeZero, setIncludeZero] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [refreshing, setRefreshing] = useState(false);
  const [openingUpload, setOpeningUpload] = useState(false);

  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [bagMap, setBagMap] = useState<Map<string, AggregatedCatalogItem>>(new Map());
  const [modalItem, setModalItem] = useState<AggregatedCatalogItem | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1900);
    return () => clearTimeout(id);
  }, [toast]);

  // Restore saved & bag from localStorage
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem('cubix_v2_saved') || '[]') as string[];
      setSavedKeys(new Set(s));
      const b = JSON.parse(localStorage.getItem('cubix_v2_bag') || '[]') as [
        string,
        AggregatedCatalogItem,
      ][];
      setBagMap(new Map(b));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistState = (nextSaved: Set<string>, nextBag: Map<string, AggregatedCatalogItem>) => {
    try {
      localStorage.setItem('cubix_v2_saved', JSON.stringify([...nextSaved]));
      localStorage.setItem('cubix_v2_bag', JSON.stringify([...nextBag.entries()]));
    } catch {
      // Ignore storage quota errors
    }
  };

  const refreshCatalog = useCallback(
    async (zeroFlag = includeZero, plantFilter = selectedPlantId) => {
      setRefreshing(true);
      try {
        const qs = new URLSearchParams();
        if (zeroFlag) qs.set('includeZero', 'true');
        if (plantFilter !== 'all') qs.set('plantId', plantFilter);
        const res = await fetch(`/api/catalog?${qs.toString()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          items: AggregatedCatalogItem[];
          plants: Plant[];
          source: string;
        };
        setItems(data.items);
        setPlants(data.plants);
        setSource(data.source);
      } finally {
        setRefreshing(false);
      }
    },
    [includeZero, selectedPlantId],
  );

  // Auto-refresh when returning to browser tab so plant uploads appear immediately
  useEffect(() => {
    const onFocus = () => {
      void refreshCatalog();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshCatalog]);

  const byCode = useMemo(() => {
    const map = new Map<string, AggregatedCatalogItem[]>();
    for (const item of items) {
      const list = map.get(item.code) || [];
      list.push(item);
      map.set(item.code, list);
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (activeCat !== 'All' && item.category !== activeCat) return false;
      if (!q) return true;
      const plantMatch = item.plants.some((p) => p.plantName.toLowerCase().includes(q));
      return (
        item.code.toLowerCase().includes(q) ||
        item.color.toLowerCase().includes(q) ||
        item.sizes.some((s) => s.toLowerCase().includes(q)) ||
        plantMatch
      );
    });

    if (sortBy === 'qty_desc') return [...list].sort((a, b) => b.totalQty - a.totalQty);
    if (sortBy === 'qty_asc') return [...list].sort((a, b) => a.totalQty - b.totalQty);
    if (sortBy === 'price_asc') return [...list].sort((a, b) => (a.mrpMin ?? 99999) - (b.mrpMin ?? 99999));
    if (sortBy === 'price_desc') return [...list].sort((a, b) => (b.mrpMax ?? 0) - (a.mrpMax ?? 0));
    if (sortBy === 'code_asc') return [...list].sort((a, b) => a.code.localeCompare(b.code));
    return list;
  }, [items, activeCat, query, sortBy]);

  const hasActiveFilter = selectedPlantId !== 'all' || sortBy !== 'newest' || includeZero;

  const visibleSlice = filtered.slice(0, shown);

  function toggleSave(item: AggregatedCatalogItem) {
    const next = new Set(savedKeys);
    if (next.has(item.key)) {
      next.delete(item.key);
      showToast('Removed from saved');
    } else {
      next.add(item.key);
      showToast('Saved style');
    }
    setSavedKeys(next);
    persistState(next, bagMap);
  }

  function toggleBag(item: AggregatedCatalogItem) {
    const next = new Map(bagMap);
    if (next.has(item.key)) {
      next.delete(item.key);
      showToast('Removed from bag');
    } else {
      next.set(item.key, item);
      showToast('Added to bag');
    }
    setBagMap(next);
    persistState(savedKeys, next);
  }

  function clearBag() {
    const empty = new Map<string, AggregatedCatalogItem>();
    setBagMap(empty);
    persistState(savedKeys, empty);
    showToast('Bag cleared');
  }

  async function copyOrderList() {
    const list = [...bagMap.values()];
    const lines = list.map(
      (x, idx) =>
        `${idx + 1}. ${x.code} - ${x.color.toUpperCase()} (${x.category}) · Avl: ${x.totalQty}`,
    );
    const whatsappText = `Cubix Order List (${lines.length} styles):\n${lines.join('\n')}`;
    await navigator.clipboard.writeText(whatsappText);
    showToast('Copied order list for WhatsApp!');

    // Save order audit copy in backend (best-effort)
    void fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: list.map((x) => ({
          code: x.code,
          color: x.color,
          category: x.category,
          totalQty: x.totalQty,
        })),
        whatsappText,
      }),
    });
  }

  function openDetail(item: AggregatedCatalogItem) {
    setModalItem(item);
    setGalleryIdx(0);
  }

  const savedItems = useMemo(
    () => items.filter((item) => savedKeys.has(item.key)),
    [items, savedKeys],
  );
  const bagItems = useMemo(() => [...bagMap.values()], [bagMap]);
  const isStaff = user.role === 'super_admin' || user.role === 'admin';

  function renderProductCard(item: AggregatedCatalogItem) {
    const isSaved = savedKeys.has(item.key);
    const inBag = bagMap.has(item.key);
    const swatch = COLOR_HEX[item.color] || '#d4d4d8';

    return (
      <div key={item.key} className="p-card" onClick={() => openDetail(item)}>
        <div className="p-img-wrap">
          {item.imageUrl ? (
            <img src={thumbUrl(item.imageUrl)} loading="lazy" alt={`${item.code} ${item.color}`} />
          ) : (
            <div className="p-placeholder">
              <div className="p-placeholder-swatch" style={{ background: swatch }} />
              <div className="p-placeholder-code">{item.code}</div>
              <div className="p-placeholder-tag">{item.color} · Photo Pending</div>
            </div>
          )}

          <button
            type="button"
            className={`p-heart ${isSaved ? 'saved' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleSave(item);
            }}
            aria-label="Save style"
          >
            {isSaved ? '♥' : '♡'}
          </button>

          <span className={`p-stock-pill ${item.totalQty <= 0 ? 'zero' : ''}`}>
            {item.totalQty.toLocaleString()} {item.unit.toLowerCase()}
          </span>
        </div>

        <div className="p-info">
          <div style={{ minWidth: 0 }}>
            <div className="p-code">{item.code}</div>
            <div className="p-color">
              {item.color} · {item.category}
            </div>
            <div className="p-sub-meta">
              {item.sizes.length > 0 ? item.sizes.join(', ') : 'Standard'}
              {item.mrpMin !== null ? ` · ₹${item.mrpMin}` : ''}
            </div>
          </div>

          <button
            type="button"
            className={`p-add ${inBag ? 'in-bag' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleBag(item);
            }}
            aria-label="Add to bag"
          >
            {inBag ? '✓' : '+'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <AppHeader user={user} />
      {source === 'github_mirror' && (
        <div style={{ marginBottom: 10 }}>
          <span className="badge-pill badge-warn">Showing backup mirror snapshot</span>
        </div>
      )}

      {tab === 'home' && (
        <section>
          <div style={{ position: 'relative' }}>
            <div className="search-pill">
              <Search size={16} style={{ color: 'var(--ink-muted)' }} />
              <input
                type="search"
                placeholder="Search article code, color, or size..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShown(PAGE_SIZE);
                }}
              />
              <button
                type="button"
                onClick={() => void refreshCatalog()}
                disabled={refreshing}
                style={{
                  border: 'none',
                  background: '#F1F3F5',
                  cursor: refreshing ? 'wait' : 'pointer',
                  color: 'var(--ink-secondary)',
                  borderRadius: 999,
                  width: 32,
                  height: 32,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
                title="Refresh live stock"
                aria-label="Refresh live stock"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen((o) => !o)}
                style={{
                  border: 'none',
                  background: hasActiveFilter || filterOpen ? '#111111' : '#F1F3F5',
                  color: hasActiveFilter || filterOpen ? '#FFFFFF' : '#111111',
                  borderRadius: 999,
                  width: 32,
                  height: 32,
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
                title="Sort & Filters"
                aria-label="Sort & Filters"
                aria-expanded={filterOpen}
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>

            {filterOpen && (
              <div
                className="panel"
                style={{
                  marginBottom: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>Sort &amp; Filters</span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        className="btn-light"
                        style={{ padding: '4px 12px', fontSize: 11.5 }}
                        onClick={() => {
                          setSelectedPlantId('all');
                          setSortBy('newest');
                          setIncludeZero(false);
                          void refreshCatalog(false, 'all');
                        }}
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-light"
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      onClick={() => setFilterOpen(false)}
                      aria-label="Close filters"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="field-label">Sort By</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(
                      [
                        ['newest', 'Newest'],
                        ['qty_desc', 'Stock: High → Low'],
                        ['qty_asc', 'Stock: Low → High'],
                        ['price_asc', 'MRP: Low → High'],
                        ['price_desc', 'MRP: High → Low'],
                        ['code_asc', 'Code A–Z'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={`chip ${sortBy === key ? 'active' : ''}`}
                        onClick={() => setSortBy(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="field-label">Plant Unit</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className={`chip ${selectedPlantId === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedPlantId('all');
                        void refreshCatalog(includeZero, 'all');
                      }}
                    >
                      All Plants
                    </button>
                    {plants.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`chip ${selectedPlantId === p.id ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedPlantId(p.id);
                          void refreshCatalog(includeZero, p.id);
                        }}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {isStaff && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={includeZero}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIncludeZero(checked);
                        void refreshCatalog(checked, selectedPlantId);
                      }}
                    />
                    Include 0-stock rows
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Category Tabs */}
          <div className="chip-row">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${activeCat === cat ? 'active' : ''}`}
                onClick={() => {
                  setActiveCat(cat);
                  setShown(PAGE_SIZE);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="meta-row">
            <span>
              {plants.length} plants · {filtered.length.toLocaleString()} live styles
              {refreshing ? ' · Updating...' : ''}
            </span>
            {visibleSlice.length < filtered.length && (
              <span>Showing {visibleSlice.length.toLocaleString()}</span>
            )}
          </div>

          {refreshing ? (
            <div className="grid" aria-busy="true" aria-label="Refreshing live stock">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton-card">
                  <div className="skeleton" style={{ aspectRatio: '4 / 5', borderRadius: 0 }} />
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="skeleton" style={{ width: '58%', height: 15 }} />
                    <div className="skeleton" style={{ width: '76%', height: 12 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state panel">
              <div className="empty-title">No live stock matched</div>
              <div className="empty-sub">
                {items.length === 0
                  ? 'No plant has published stock JSON yet. Plant Heads can upload Tally StkGrpSum.json from the Upload Portal.'
                  : 'Try clearing your search or switching plant/category filters.'}
              </div>
              {isStaff && items.length === 0 && (
                <Link
                  href="/upload"
                  className="btn-dark"
                  onClick={() => setOpeningUpload(true)}
                  style={{ opacity: openingUpload ? 0.75 : 1, pointerEvents: openingUpload ? 'none' : 'auto' }}
                >
                  {openingUpload ? <span className="btn-spinner" /> : <Upload size={15} />}
                  {openingUpload ? 'Opening Upload Portal...' : 'Go to Plant Upload Portal'}
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="grid">{visibleSlice.map(renderProductCard)}</div>
              {shown < filtered.length && (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 24 }}>
                  <button
                    type="button"
                    className="btn-dark"
                    onClick={() => setShown((s) => s + PAGE_SIZE)}
                  >
                    Load More ({filtered.length - shown} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'saved' && (
        <section>
          <div className="meta-row">
            <span>Saved Styles</span>
            <span>{savedItems.length}</span>
          </div>
          {savedItems.length === 0 ? (
            <div className="empty-state panel">
              <div className="empty-title">No saved styles yet</div>
              <div className="empty-sub">Click or tap the heart on any footwear card to bookmark it here.</div>
              <button type="button" className="btn-dark" onClick={() => setTab('home')}>
                Browse Live Catalog
              </button>
            </div>
          ) : (
            <div className="grid">{savedItems.map(renderProductCard)}</div>
          )}
        </section>
      )}

      {tab === 'bag' && (
        <section>
          <div className="meta-row">
            <span>Order Bag</span>
            <span>
              {bagItems.length} item{bagItems.length === 1 ? '' : 's'}
            </span>
          </div>
          {bagItems.length === 0 ? (
            <div className="empty-state panel">
              <div className="empty-title">Your bag is empty</div>
              <div className="empty-sub">Click or tap + on any article to add it to your WhatsApp order list.</div>
              <button type="button" className="btn-dark" onClick={() => setTab('home')}>
                Explore Collection
              </button>
            </div>
          ) : (
            <>
              <div className="bag-list">
                {bagItems.map((item) => (
                  <div key={item.key} className="bag-item">
                    {item.imageUrl ? (
                      <img src={thumbUrl(item.imageUrl)} alt={`${item.code} ${item.color}`} />
                    ) : (
                      <div
                        style={{
                          width: 64,
                          height: 78,
                          borderRadius: 12,
                          background: COLOR_HEX[item.color] || '#e5e7eb',
                        }}
                      />
                    )}
                    <div className="bag-meta">
                      <div className="bag-code">{item.code}</div>
                      <div className="bag-col">
                        {item.color} · {item.category} · Total Stock: {item.totalQty}
                      </div>
                    </div>
                    <button type="button" className="icon-btn" onClick={() => toggleBag(item)}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <div className="summary-card">
                <button type="button" className="btn-dark" style={{ width: '100%' }} onClick={() => void copyOrderList()}>
                  Copy Order List for WhatsApp
                </button>
                <button type="button" className="btn-light" style={{ width: '100%' }} onClick={clearBag}>
                  Clear Bag
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Expanded Product Modal (Shows Plant-Wise Stock Breakdown) */}
      {modalItem && (
        <div className="modal-bg" onClick={() => setModalItem(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-img-box">
              {modalItem.galleryUrls.length > 0 ? (
                <>
                  <img
                    src={hiResUrl(modalItem.galleryUrls[galleryIdx] || modalItem.imageUrl!)}
                    alt={`${modalItem.code} ${modalItem.color}`}
                  />
                  {modalItem.galleryUrls.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="gal-btn gal-prev"
                        onClick={() =>
                          setGalleryIdx(
                            (i) => (i - 1 + modalItem.galleryUrls.length) % modalItem.galleryUrls.length,
                          )
                        }
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        className="gal-btn gal-next"
                        onClick={() => setGalleryIdx((i) => (i + 1) % modalItem.galleryUrls.length)}
                      >
                        ›
                      </button>
                      <div className="gal-dots">
                        {modalItem.galleryUrls.map((u, idx) => (
                          <span
                            key={u}
                            className={`gal-dot ${idx === galleryIdx ? 'active' : ''}`}
                            onClick={() => setGalleryIdx(idx)}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="p-placeholder" style={{ minHeight: 320 }}>
                  <div
                    className="p-placeholder-swatch"
                    style={{ background: COLOR_HEX[modalItem.color] || '#d4d4d8', width: 64, height: 64 }}
                  />
                  <div className="p-placeholder-code" style={{ fontSize: 28 }}>
                    {modalItem.code}
                  </div>
                  <div className="p-placeholder-tag">
                    {modalItem.color} · ImageKit photo not uploaded yet
                  </div>
                </div>
              )}
            </div>

            <div className="modal-details">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div className="modal-title">{modalItem.code}</div>
                  <div className="modal-sub">
                    {modalItem.color} · {modalItem.category}
                    {modalItem.mrpMin !== null
                      ? modalItem.mrpMax && modalItem.mrpMax !== modalItem.mrpMin
                        ? ` · MRP ₹${modalItem.mrpMin}–₹${modalItem.mrpMax}`
                        : ` · MRP ₹${modalItem.mrpMin}`
                      : ''}
                  </div>
                </div>
                <button type="button" className="icon-btn" onClick={() => setModalItem(null)}>
                  ✕
                </button>
              </div>

              {/* Total Stock Headline */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge-pill badge-ok" style={{ fontSize: 12.5, padding: '5px 12px' }}>
                  Total Live Stock: {modalItem.totalQty.toLocaleString()} {modalItem.unit.toLowerCase()}
                </span>
                {modalItem.sizes.length > 0 && (
                  <span className="badge-pill badge-muted">Sizes: {modalItem.sizes.join(', ')}</span>
                )}
              </div>

              {/* Plant-Wise Breakdown */}
              <div>
                <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginBottom: 6 }}>
                  Plant-wise stock availability
                </div>
                <div className="plant-breakdown">
                  {modalItem.plants.map((p) => (
                    <div key={p.plantId} className="plant-row">
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.plantName}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {p.sizes
                            .map(
                              (s) =>
                                `${s.sizeRange}${s.mrp ? ` (₹${s.mrp})` : ''}: ${s.qty}`,
                            )
                            .join(' · ')}
                        </div>
                      </div>
                      <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {p.qty.toLocaleString()} {p.unit.toLowerCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Available Colors for this Article Code */}
              <div>
                <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginBottom: 6 }}>
                  Available colors
                </div>
                <div className="variant-row">
                  {(byCode.get(modalItem.code) || [modalItem]).map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      className={`chip ${v.key === modalItem.key ? 'active' : ''}`}
                      onClick={() => openDetail(v)}
                    >
                      <span
                        className="swatch-dot"
                        style={{ background: COLOR_HEX[v.color] || '#cfc9be' }}
                      />
                      {v.color} ({v.totalQty})
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-dark"
                  style={{ width: '100%' }}
                  onClick={() => toggleBag(modalItem)}
                >
                  {bagMap.has(modalItem.key) ? 'Remove from Bag' : 'Add to Bag'}
                </button>
                {modalItem.imageUrl && (
                  <a
                    className="btn-light"
                    href={modalItem.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Full Size ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Nav */}
      <nav className="bottom-nav">
        <button
          type="button"
          className={`nav-item ${tab === 'home' ? 'active' : ''}`}
          onClick={() => setTab('home')}
        >
          <Home size={19} strokeWidth={1.7} />
          <span className="nav-label">Home</span>
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'saved' ? 'active' : ''}`}
          onClick={() => setTab('saved')}
        >
          <Heart size={19} strokeWidth={1.7} />
          <span className="nav-label">Saved</span>
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'bag' ? 'active' : ''}`}
          onClick={() => setTab('bag')}
        >
          <ShoppingBag size={19} strokeWidth={1.7} />
          {bagItems.length > 0 && <span className="badge">{bagItems.length}</span>}
          <span className="nav-label">Bag</span>
        </button>
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
