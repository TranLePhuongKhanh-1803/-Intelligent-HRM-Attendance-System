import React from 'react';
import { LuSearch, LuChevronLeft, LuChevronRight, LuFilter } from 'react-icons/lu';
import { EmptyState, LoadingState } from './EmptyState';

export const DataTable = ({
  columns = [],
  data = [],
  loading = false,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  filters = null,
  actions = null,
  page = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange,
  emptyTitle = 'Không tìm thấy dữ liệu',
  emptyDescription = 'Không có kết quả nào phù hợp với bộ lọc hiện tại.',
  onEmptyAction,
  emptyActionLabel,
  className = ''
}) => {
  return (
    <div
      className={`data-table-container-enterprise ${className}`}
      style={{
        background: 'var(--bg-card)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Top Bar: Search, Filters, Extra Actions */}
      {(onSearchChange || filters || actions) && (
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'var(--bg-secondary)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flex: 1 }}>
            {onSearchChange && (
              <div style={{ position: 'relative', minWidth: '240px', maxWidth: '360px', flex: 1 }}>
                <LuSearch
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)'
                  }}
                  size={16}
                />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '38px', height: '38px', fontSize: '0.875rem' }}
                  placeholder={searchPlaceholder}
                  value={searchValue}
                  onChange={(e) => onSearchChange(e.target.value)}
                />
              </div>
            )}
            {filters}
          </div>

          {actions && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Table Content */}
      <div style={{ overflowX: 'auto', width: '100%' }}>
        {loading ? (
          <LoadingState />
        ) : data.length === 0 ? (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        ) : (
          <table
            className="enterprise-table"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
              fontSize: '0.875rem'
            }}
          >
            <thead>
              <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-color)' }}>
                {columns.map((col, idx) => (
                  <th
                    key={col.key || idx}
                    style={{
                      padding: '12px 16px',
                      color: 'var(--text-muted)',
                      fontWeight: 600,
                      fontSize: '0.78rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      whiteSpace: 'nowrap',
                      textAlign: col.align || 'left',
                      width: col.width || 'auto'
                    }}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, rowIdx) => (
                <tr
                  key={row._id || row.id || rowIdx}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    transition: 'background var(--transition-fast)'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-glass-hover)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  {columns.map((col, colIdx) => (
                    <td
                      key={col.key || colIdx}
                      style={{
                        padding: '14px 16px',
                        color: 'var(--text-primary)',
                        verticalAlign: 'middle',
                        textAlign: col.align || 'left'
                      }}
                    >
                      {col.render ? col.render(row, rowIdx) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer & Pagination */}
      {totalPages > 1 && onPageChange && (
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '0.8125rem'
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>
            Hiển thị trang <strong style={{ color: 'var(--text-primary)' }}>{page}</strong> / {totalPages}
            {totalItems > 0 && ` (Tổng số ${totalItems} bản ghi)`}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: '0.8125rem', opacity: page <= 1 ? 0.5 : 1 }}
              aria-label="Trang trước"
            >
              <LuChevronLeft size={16} />
              <span>Trước</span>
            </button>

            <span style={{ padding: '0 8px', fontWeight: 600, color: 'var(--accent-primary)' }}>
              {page}
            </span>

            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: '0.8125rem', opacity: page >= totalPages ? 0.5 : 1 }}
              aria-label="Trang sau"
            >
              <span>Sau</span>
              <LuChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataTable;
