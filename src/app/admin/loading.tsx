export default function AdminLoading() {
  return (
    <div className="app" aria-busy="true" aria-label="Loading admin console">
      <div className="nav-progress-bar" />
      <header className="app-header">
        <div className="brand">
          <div className="skeleton" style={{ width: 112, height: 34 }} />
          <div className="skeleton skeleton-pill" style={{ width: 150, height: 14 }} />
        </div>
        <div className="header-actions">
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
        </div>
      </header>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="skeleton" style={{ width: 220, height: 28 }} />
          <div className="skeleton" style={{ width: 340, height: 14 }} />
        </div>
        <div className="skeleton skeleton-pill" style={{ width: 132, height: 38 }} />
      </div>

      <div className="chip-row" style={{ marginBottom: 14 }}>
        {[118, 168, 134, 152].map((w, i) => (
          <div key={i} className="skeleton skeleton-pill" style={{ width: w, height: 36, flexShrink: 0 }} />
        ))}
      </div>

      <div className="panel" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="skeleton" style={{ width: 160, height: 14 }} />
          <div className="skeleton" style={{ width: 190, height: 46 }} />
          <div className="skeleton" style={{ width: 300, height: 12 }} />
        </div>
        <div className="skeleton skeleton-pill" style={{ width: 132, height: 40 }} />
      </div>

      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="skeleton" style={{ width: 220, height: 20 }} />
        <div className="skeleton" style={{ width: '100%', height: 38 }} />
        <div className="skeleton" style={{ width: '100%', height: 38 }} />
        <div className="skeleton" style={{ width: '100%', height: 38 }} />
      </div>
    </div>
  );
}
