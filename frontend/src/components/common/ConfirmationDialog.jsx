import React from 'react';
import { LuTriangleAlert, LuCheck } from 'react-icons/lu';
import { Modal } from './Modal';

export const ConfirmationDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Xác nhận hành động',
  message = 'Bạn có chắc chắn muốn thực hiện hành động này?',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  variant = 'danger',
  loading = false
}) => {
  const isDanger = variant === 'danger';

  const footer = (
    <>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onClose}
        disabled={loading}
      >
        {cancelText}
      </button>
      <button
        type="button"
        className={`btn ${isDanger ? 'btn-danger' : 'btn-primary'}`}
        onClick={onConfirm}
        disabled={loading}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
      >
        {loading ? (
          <div className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }}></div>
        ) : isDanger ? (
          <LuTriangleAlert size={16} />
        ) : (
          <LuCheck size={16} />
        )}
        <span>{confirmText}</span>
      </button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="440px"
      icon={LuTriangleAlert}
      footer={footer}
    >
      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: isDanger ? 'rgba(239, 68, 68, 0.12)' : 'rgba(99, 102, 241, 0.12)',
            color: isDanger ? '#ef4444' : '#6366f1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <LuTriangleAlert size={20} />
        </div>
        <div>
          <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
            {message}
          </p>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmationDialog;
