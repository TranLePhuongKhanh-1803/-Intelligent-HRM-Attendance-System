import React, { useState, useEffect, useCallback } from 'react';
import {
  LuQrCode,
  LuDownload,
  LuRefreshCw,
  LuShieldCheck,
  LuX,
  LuCheck,
  LuTriangleAlert,
} from 'react-icons/lu';
import api from '../../services/api';

const PersonalQRModal = ({ isOpen, onClose }) => {
  const [qrInfo, setQrInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const fetchMyQR = useCallback(async () => {
    setLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await api.get('/auth/me/qr');
      setQrInfo(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Không thể tải mã QR cá nhân. Vui lòng thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchMyQR();
    }
  }, [isOpen, fetchMyQR]);

  const handleRegenerate = async () => {
    const ok = window.confirm(
      'Tạo mã QR mới sẽ vô hiệu hóa ngay lập tức mã QR cũ đã tải trước đó.\nBạn có chắc chắn muốn cấp lại mã QR cá nhân?'
    );
    if (!ok) return;

    setRegenerating(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await api.post('/auth/me/qr/regenerate');
      setQrInfo(res.data);
      setFeedback({
        type: 'success',
        message: res.data.message || 'Đã tạo mới mã QR cá nhân. Mã QR cũ đã bị vô hiệu hóa.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Không thể tạo mới mã QR. Vui lòng thử lại.',
      });
    } finally {
      setRegenerating(false);
    }
  };

  const handleDownloadBadge = () => {
    if (!qrInfo?.qrCode) return;

    const img = new window.Image();
    img.onload = () => {
      const width = 560;
      const height = 700;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Top navy header bar
      ctx.fillStyle = '#0f2952';
      ctx.fillRect(0, 0, width, 118);

      // Accent gold stripe
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 118, width, 6);

      // Header text
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText('THẺ QR CHẤM CÔNG CÁ NHÂN', width / 2, 54);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
      ctx.fillText('INTELLIGENT HRM • XÁC THỰC HMAC-SHA256', width / 2, 86);

      // QR Code box with generous white quiet zone
      const qrSize = 360;
      const qrX = (width - qrSize) / 2;
      const qrY = 152;

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(qrX - 14, qrY - 14, qrSize + 28, qrSize + 28);
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      // Employee Info Footer
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
      ctx.fillText(qrInfo.name || 'Nhân viên', width / 2, 574);

      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 19px "Consolas", "Segoe UI", monospace';
      const metaText = [qrInfo.employeeCode, qrInfo.department].filter(Boolean).join('  •  ');
      ctx.fillText(metaText || 'Mã định danh cá nhân', width / 2, 610);

      ctx.fillStyle = '#64748b';
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Mã QR định danh riêng — Không chia sẻ cho người khác', width / 2, 654);

      const link = document.createElement('a');
      const safeCode = (qrInfo.employeeCode || 'NV').replace(/[^a-zA-Z0-9_-]/g, '');
      link.download = `QR-ChamCong-${safeCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrInfo.qrCode;
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{ zIndex: 1100 }}
    >
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 440, width: '94%' }}
      >
        <div className="modal-header">
          <h3
            className="modal-title"
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <LuQrCode size={18} style={{ color: 'var(--brand-primary, #2563eb)' }} />
            <span>Thẻ QR Chấm công cá nhân</span>
          </h3>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            <LuX size={18} />
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '44px 16px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontSize: '13px' }}>Đang khởi tạo mã QR bảo mật của bạn...</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {feedback.message && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  lineHeight: 1.4,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  background:
                    feedback.type === 'error'
                      ? 'var(--status-danger-bg, rgba(239,68,68,0.1))'
                      : 'var(--status-success-bg, rgba(16,185,129,0.1))',
                  color:
                    feedback.type === 'error'
                      ? 'var(--status-danger-text, #dc2626)'
                      : 'var(--status-success-text, #059669)',
                  border: `1px solid ${
                    feedback.type === 'error'
                      ? 'var(--status-danger-border, rgba(239,68,68,0.3))'
                      : 'var(--status-success-border, rgba(16,185,129,0.3))'
                  }`,
                }}
              >
                {feedback.type === 'error' ? (
                  <LuTriangleAlert size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
                ) : (
                  <LuCheck size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {qrInfo?.qrCode && (
              <div
                style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  padding: '18px 16px',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
                }}
              >
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    color: '#1d4ed8',
                    textTransform: 'uppercase',
                    marginBottom: '10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <LuShieldCheck size={14} />
                  <span>Mã định danh cá nhân • Chữ ký HMAC-SHA256</span>
                </div>

                <img
                  src={qrInfo.qrCode}
                  alt={`Mã QR chấm công của ${qrInfo.name}`}
                  style={{
                    width: '230px',
                    height: '230px',
                    display: 'block',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#ffffff',
                  }}
                />

                <div style={{ marginTop: '12px', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                  {qrInfo.name}
                </div>
                <div
                  style={{
                    marginTop: '3px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                  }}
                >
                  {qrInfo.employeeCode && (
                    <span
                      style={{
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontFamily: 'monospace',
                      }}
                    >
                      {qrInfo.employeeCode}
                    </span>
                  )}
                  {qrInfo.department && <span>{qrInfo.department}</span>}
                </div>
              </div>
            )}

            <div
              style={{
                fontSize: '12px',
                color: 'var(--text-secondary)',
                background: 'var(--bg-elevated, rgba(148, 163, 184, 0.08))',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                padding: '10px 12px',
                lineHeight: 1.45,
              }}
            >
              <strong>Hướng dẫn sử dụng:</strong> Tải thẻ QR về điện thoại hoặc in ra thẻ nhân viên.
              Khi camera Face ID gặp sự cố, mở <strong>Chấm công → Chế độ QR</strong> và đưa mã này
              vào máy quét (hoặc chọn <em>Quét từ ảnh QR</em>). Hệ thống chỉ chấp nhận đúng mã QR chính chủ của tài khoản đang đăng nhập.
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleDownloadBadge}
                disabled={!qrInfo?.qrCode}
                style={{
                  flex: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  padding: '9px 14px',
                }}
              >
                <LuDownload size={15} />
                <span>Tải thẻ QR (PNG)</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRegenerate}
                disabled={regenerating}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  padding: '9px 14px',
                }}
              >
                <LuRefreshCw size={14} className={regenerating ? 'spin' : ''} />
                <span>{regenerating ? 'Đang cấp lại...' : 'Cấp lại mã mới'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PersonalQRModal;
