export default function HomeLoading() {
  return (
    <div className="app" aria-busy="true" aria-label="Loading catalog">
      <div className="nav-progress-bar" />
      <header className="app-header">
        <div className="brand">
          <div className="skeleton" style={{ width: 112, height: 34 }} />
          <div className="skeleton skeleton-pill" style={{ width: 118, height: 14 }} />
        </div>
        <div className="header-actions">
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
        </div>
      </header>

      <div className="skeleton skeleton-pill" style={{ width: '100%', height: 50, marginBottom: 14 }} />

      <div className="chip-row" style={{ marginBottom: 10 }}>
        {[64, 72, 90, 74, 72, 86, 98].map((w, i) => (
          <div key={i} className="skeleton skeleton-pill" style={{ width: w, height: 34, flexShrink: 0 }} />
        ))}
      </div>

      <div className="skeleton skeleton-pill" style={{ width: 190, height: 14, marginBottom: 14 }} />

      <div className="grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="skeleton-card">
            <div className="skeleton" style={{ aspectRatio: '4 / 5', borderRadius: 0 }} />
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton" style={{ width: '58%', height: 15 }} />
              <div className="skeleton" style={{ width: '76%', height: 12 }} />
              <div className="skeleton" style={{ width: '48%', height: 11 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
