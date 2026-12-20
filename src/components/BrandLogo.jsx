const BrandLogo = ({ size = 'md', subtitle = null, onDark = false }) => {
  const height = size === 'sm' ? '50px' : size === 'lg' ? '96px' : '64px';

  return (
    <div className="d-inline-flex align-items-center gap-2 text-decoration-none">
      <div
        className="d-inline-flex align-items-center justify-content-center rounded-3"
        style={{
          padding: size === 'lg' ? '6px 16px' : '4px 10px',
          backgroundColor: onDark ? 'rgba(255, 255, 255, 0.96)' : 'transparent',
          boxShadow: onDark ? '0 4px 14px rgba(0, 0, 0, 0.18)' : 'none',
        }}
      >
        <img
          src="/logo.webp"
          alt="FAIR AI Logo"
          style={{
            height,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>
      {subtitle && (
        <small
          style={{
            fontSize: '12px',
            fontWeight: 600,
            color: onDark ? 'rgba(244, 251, 251, 0.82)' : 'var(--text-muted)',
            display: 'block',
            lineHeight: 1.2,
          }}
        >
          {subtitle}
        </small>
      )}
    </div>
  );
};

export default BrandLogo;
