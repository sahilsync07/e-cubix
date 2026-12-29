export default function UploadLoading() {
  return (
    <div className="app" aria-busy="true" aria-label="Loading upload portal">
      <div className="nav-progress-bar" />
      <header className="app-header">
        <div className="brand">
          <div className="skeleton" style={{ width: 112, height: 34 }} />
          <div className="skeleton skeleton-pill" style={{ width: 140, height: 14 }} />
        </div>
        <div className="header-actions">
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <div className="skeleton" style={{ width: 42, height: 42, borderRadius: '50%' }} />
        </div>
      </header>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="skeleton" style={{ width: 210, height: 28 }} />
          <div className="skeleton" style={{ width: 320, height: 14 }} />
        </div>
        <div className="skeleton skeleton-pill" style={{ width: 146, height: 38 }} />
      </div>

      <div className="panel" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="skeleton" style={{ width: '100%', height: 46 }} />
        <div className="skeleton" style={{ width: '100%', height: 98 }} />
      </div>

      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="skeleton" style={{ width: 240, height: 22 }} />
        <div className="skeleton" style={{ width: '100%', height: 42 }} />
        <div className="skeleton" style={{ width: '100%', height: 42 }} />
        <div className="skeleton" style={{ width: '100%', height: 42 }} />
      </div>
    </div>
  );
}
