import { useState, useEffect, useRef } from 'react';

const getPageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push('ellipsis-right');
  pages.push(totalPages);
  return pages;
};

const PaginationFooter = ({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'records',
  pageSizeOptions = [10, 20, 50],
  selectId = 'pagination-page-size',
  extraRight = null,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const pageNumbers = getPageNumbers(safeCurrentPage, totalPages);

  return (
    <div
      className="px-4 py-3 d-flex flex-column flex-md-row align-items-center justify-content-between gap-3"
      style={{
        backgroundColor: 'var(--bg-surface-soft)',
        borderTop: '1px solid var(--border-subtle)',
      }}
    >
      <div className="d-flex flex-wrap align-items-center gap-3 small text-theme-muted">
        <span>
          Showing <strong className="text-theme-primary">{startIndex + 1}–{endIndex}</strong> of{' '}
          <strong className="text-theme-primary">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <div className="d-flex align-items-center gap-2 position-relative" ref={dropdownRef}>
            <span className="mb-0">Rows:</span>
            <button
              id={selectId}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              className="btn btn-sm d-inline-flex align-items-center justify-content-between gap-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: `1px solid ${menuOpen ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                borderRadius: '10px',
                padding: '5px 12px',
                fontSize: '12.5px',
                fontWeight: 500,
                minWidth: '104px',
                boxShadow: menuOpen ? '0 0 0 3px var(--brand-soft)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
                transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
              }}
            >
              <span>{pageSize} / page</span>
              <i
                className={`bi bi-chevron-${menuOpen ? 'up' : 'down'}`}
                style={{ fontSize: '11px', color: 'var(--text-muted)' }}
              ></i>
            </button>

            {menuOpen && (
              <div
                role="listbox"
                aria-labelledby={selectId}
                className="position-absolute p-1"
                style={{
                  bottom: 'calc(100% + 6px)',
                  left: '36px',
                  minWidth: '128px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '12px',
                  boxShadow: '0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06)',
                  zIndex: 40,
                }}
              >
                {pageSizeOptions.map((size) => {
                  const isActive = size === pageSize;
                  return (
                    <button
                      key={size}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        onPageSizeChange(size);
                        setMenuOpen(false);
                      }}
                      className="w-100 btn btn-sm d-flex align-items-center justify-content-between gap-2 text-start border-0"
                      style={{
                        backgroundColor: isActive ? 'var(--brand-soft)' : 'transparent',
                        color: isActive ? 'var(--brand-primary)' : 'var(--text-primary)',
                        borderRadius: '8px',
                        padding: '7px 10px',
                        fontSize: '12.5px',
                        fontWeight: isActive ? 600 : 500,
                        transition: 'background-color 0.15s ease, color 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.backgroundColor = 'var(--bg-surface-muted)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }
                      }}
                    >
                      <span>{size} / page</span>
                      {isActive && <i className="bi bi-check2" style={{ fontSize: '14px' }}></i>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {extraRight}
      </div>

      <div className="d-flex align-items-center gap-1 flex-wrap justify-content-center">
        <button
          type="button"
          className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
          disabled={safeCurrentPage <= 1}
          onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
          aria-label="Previous page"
        >
          <i className="bi bi-chevron-left"></i>
          <span className="d-none d-sm-inline">Prev</span>
        </button>

        {pageNumbers.map((item) =>
          typeof item === 'string' ? (
            <span key={item} className="px-2 small text-theme-muted">
              &hellip;
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`btn btn-sm px-2 py-1 ${
                item === safeCurrentPage ? 'app-btn-primary' : 'app-btn-outline'
              }`}
              style={{ minWidth: '32px' }}
              onClick={() => onPageChange(item)}
              aria-current={item === safeCurrentPage ? 'page' : undefined}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          className="btn app-btn-outline btn-sm px-2 py-1 d-inline-flex align-items-center gap-1"
          disabled={safeCurrentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safeCurrentPage + 1))}
          aria-label="Next page"
        >
          <span className="d-none d-sm-inline">Next</span>
          <i className="bi bi-chevron-right"></i>
        </button>
      </div>
    </div>
  );
};

export default PaginationFooter;
