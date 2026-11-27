import React from 'react';

export const LoadingState = ({ message = 'Đang tải dữ liệu...' }) => {
  return (
    <div 
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center', 
        padding: '64px 24px',
        minHeight: '320px',
        width: '100%'
      }}
    >
      <div 
        style={{
          width: '40px',
          height: '40px',
          border: '3px solid var(--border-default)',
          borderTopColor: 'var(--brand-primary)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
          marginBottom: '16px'
        }}
      />
      <div style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem', fontWeight: 500 }}>
        {message}
      </div>
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
