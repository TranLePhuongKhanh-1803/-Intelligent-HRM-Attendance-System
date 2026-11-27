import React from 'react';
import { LuInbox, LuPlus } from 'react-icons/lu';

export const EmptyState = ({
  icon: Icon = LuInbox,
  title = 'Không có dữ liệu',
  description = 'Hiện tại chưa có bản ghi nào để hiển thị.',
  actionLabel,
  onAction,
  className = ''
}) => {
  return (
    <div
      className={`empty-state-enterprise ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        textAlign: 'center',
        background: 'transparent',
        minHeight: '140px',
        margin: '0 auto'
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          background: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid var(--border-color)',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '8px'
        }}
      >
        <Icon size={18} />
      </div>

      <h4 style={{ margin: '0 0 2px', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
        {title}
      </h4>

      <p style={{ margin: '0 0 12px', fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '360px', lineHeight: 1.4 }}>
        {description}
      </p>

      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="btn btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', fontSize: '0.75rem' }}
        >
          <LuPlus size={14} />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
};

export const LoadingState = ({ message = 'Đang tải dữ liệu...', minHeight = '200px' }) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: minHeight,
        gap: '12px',
        padding: '32px'
      }}
    >
      <div className="spinner" style={{ width: '36px', height: '36px', borderWidth: '3px' }}></div>
      <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)', fontWeight: 500 }}>
        {message}
      </span>
    </div>
  );
};

export default EmptyState;
