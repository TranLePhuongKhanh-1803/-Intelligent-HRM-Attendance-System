import React from 'react';
import { 
  LuClock, 
  LuCheck, 
  LuX, 
  LuBan, 
  LuLock, 
  LuFileText, 
  LuTriangleAlert,
  LuSparkles,
  LuShieldAlert
} from 'react-icons/lu';

/**
 * Standard Semantic Status Badge Component for Enterprise HRM
 * Statuses supported:
 * - pending, waiting, in_review -> Amber
 * - approved, active, published, resolved, on_time -> Emerald
 * - rejected, inactive, cancelled, absent, dispute -> Rose
 * - locked, expired -> Slate
 * - draft, info, regularization -> Sky/Indigo
 * - late, early_leave, partial -> Orange
 */
export const StatusBadge = ({ status, text, size = 'md', className = '' }) => {
  if (!status && !text) return null;

  const s = String(status || text).toLowerCase().trim();

  let config = {
    bg: 'var(--status-draft-bg)',
    color: 'var(--status-draft-text)',
    border: 'var(--status-draft-border)',
    icon: LuFileText,
    label: text || status
  };

  switch (s) {
    case 'pending':
    case 'chờ duyệt':
    case 'đang chờ':
    case 'reviewing':
    case 'reviewed':
      config = {
        bg: 'var(--status-pending-bg)',
        color: 'var(--status-pending-text)',
        border: 'var(--status-pending-border)',
        icon: LuClock,
        label: text || 'Chờ duyệt'
      };
      break;

    case 'approved':
    case 'đã duyệt':
    case 'active':
    case 'hoạt động':
    case 'published':
    case 'đã công bố':
    case 'resolved':
    case 'đã xử lý':
    case 'on_time':
    case 'đúng giờ':
    case 'present':
      config = {
        bg: 'var(--status-approved-bg)',
        color: 'var(--status-approved-text)',
        border: 'var(--status-approved-border)',
        icon: LuCheck,
        label: text || (s === 'active' ? 'Hoạt động' : s === 'on_time' ? 'Đúng giờ' : 'Đã duyệt')
      };
      break;

    case 'rejected':
    case 'từ chối':
    case 'inactive':
    case 'bị khóa':
    case 'vô hiệu':
    case 'cancelled':
    case 'đã hủy':
    case 'absent':
    case 'vắng mặt':
    case 'dispute':
    case 'khiếu nại':
      config = {
        bg: 'var(--status-rejected-bg)',
        color: 'var(--status-rejected-text)',
        border: 'var(--status-rejected-border)',
        icon: s === 'cancelled' ? LuBan : (s === 'inactive' ? LuShieldAlert : LuX),
        label: text || (s === 'inactive' ? 'Đã khóa' : s === 'cancelled' ? 'Đã hủy' : 'Từ chối')
      };
      break;

    case 'locked':
    case 'đã khóa lương':
    case 'expired':
    case 'hết hạn':
      config = {
        bg: 'var(--status-locked-bg)',
        color: 'var(--status-locked-text)',
        border: 'var(--status-locked-border)',
        icon: LuLock,
        label: text || (s === 'locked' ? 'Đã khóa' : 'Hết hạn')
      };
      break;

    case 'late':
    case 'đi muộn':
    case 'early_leave':
    case 'về sớm':
    case 'incomplete':
    case 'thiếu chấm công':
      config = {
        bg: 'var(--status-warning-bg)',
        color: 'var(--status-warning-text)',
        border: 'var(--status-warning-border)',
        icon: LuTriangleAlert,
        label: text || (s === 'late' ? 'Đi muộn' : s === 'early_leave' ? 'Về sớm' : 'Thiếu công')
      };
      break;

    case 'draft':
    case 'bản nháp':
    case 'regularization':
    case 'giải trình':
      config = {
        bg: 'var(--status-draft-bg)',
        color: 'var(--status-draft-text)',
        border: 'var(--status-draft-border)',
        icon: LuFileText,
        label: text || (s === 'draft' ? 'Bản nháp' : 'Giải trình')
      };
      break;

    default:
      config = {
        bg: 'var(--status-draft-bg)',
        color: 'var(--status-draft-text)',
        border: 'var(--status-draft-border)',
        icon: LuSparkles,
        label: text || status
      };
  }

  const Icon = config.icon;
  const sizeStyles = size === 'sm' 
    ? { fontSize: '0.72rem', padding: '2px 8px', gap: '4px' } 
    : size === 'lg' 
    ? { fontSize: '0.875rem', padding: '6px 14px', gap: '8px' } 
    : { fontSize: '0.78rem', padding: '4px 10px', gap: '6px' };

  return (
    <span
      className={`status-badge-enterprise ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        fontWeight: 600,
        borderRadius: '9999px',
        background: config.bg,
        color: config.color,
        border: `1px solid ${config.border}`,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        ...sizeStyles
      }}
    >
      <Icon style={{ flexShrink: 0 }} size={size === 'sm' ? 12 : size === 'lg' ? 16 : 14} />
      <span>{config.label}</span>
    </span>
  );
};

export default StatusBadge;
