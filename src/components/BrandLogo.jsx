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
            ? 'linear-gradient(135deg, rgba(133, 206, 209, 0.28), rgba(200, 155, 79, 0.2))'
            : 'linear-gradient(135deg, var(--brand-primary), var(--brand-primary-dark))',
          border: onDark ? '1px solid rgba(239, 249, 249, 0.22)' : '1px solid rgba(255, 255, 255, 0.15)',
          color: '#EFF9F9',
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
            FAR<span style={{ color: onDark ? '#85CED1' : 'var(--brand-primary)' }}>AI</span>
          </span>
          <span
            className="badge rounded-pill ms-1"
            style={{
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.5px',
              backgroundColor: onDark ? 'rgba(133, 206, 209, 0.18)' : 'var(--brand-soft)',
              color: onDark ? '#85CED1' : 'var(--brand-primary)',
              border: onDark ? '1px solid rgba(133, 206, 209, 0.35)' : '1px solid var(--border-subtle)',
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
