const BrandLogo = ({ size = 'md', subtitle = null, onDark = false }) => {
  const iconSize = size === 'sm' ? '34px' : size === 'lg' ? '44px' : '38px';
  const titleSize = size === 'sm' ? '1.1rem' : size === 'lg' ? '1.45rem' : '1.25rem';

  return (
    <div className="d-inline-flex align-items-center gap-2 text-decoration-none">
      <div
        className="d-flex align-items-center justify-content-center rounded-3 shadow-sm"
        style={{
          width: iconSize,
          height: iconSize,
          background: onDark
            ? 'linear-gradient(135deg, rgba(62, 167, 111, 0.25), rgba(201, 154, 73, 0.2))'
            : 'linear-gradient(135deg, var(--brand-primary), var(--brand-primary-dark))',
          border: onDark ? '1px solid rgba(243, 239, 230, 0.2)' : '1px solid rgba(255, 255, 255, 0.15)',
          color: '#FAF6EE',
        }}
      >
        <i className="bi bi-person-bounding-box" style={{ fontSize: size === 'sm' ? '16px' : '19px' }}></i>
      </div>
      <div className="lh-1">
        <div className="d-flex align-items-center gap-1">
          <span
            className="fw-bold"
            style={{
              fontFamily: '"Playfair Display", serif',
              fontSize: titleSize,
              letterSpacing: '-0.3px',
              color: onDark ? '#FAF6EE' : 'var(--text-primary)',
            }}
          >
            FAR<span style={{ color: onDark ? '#5EE09E' : 'var(--brand-primary)' }}>AI</span>
          </span>
          <span
            className="badge rounded-pill ms-1"
            style={{
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.5px',
              backgroundColor: onDark ? 'rgba(94, 224, 158, 0.16)' : 'var(--brand-soft)',
              color: onDark ? '#5EE09E' : 'var(--brand-primary)',
              border: onDark ? '1px solid rgba(94, 224, 158, 0.3)' : '1px solid var(--border-subtle)',
            }}
          >
            AI
          </span>
        </div>
        {subtitle && (
          <small
            style={{
              fontSize: '11px',
              color: onDark ? 'rgba(250, 246, 238, 0.65)' : 'var(--text-muted)',
              display: 'block',
              marginTop: '2px',
            }}
          >
            {subtitle}
          </small>
        )}
      </div>
    </div>
  );
};

export default BrandLogo;
