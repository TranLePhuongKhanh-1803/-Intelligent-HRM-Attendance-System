import React, { useState, useEffect } from 'react';
import { 
  LuDollarSign, 
  LuCalendar, 
  LuClock, 
  LuFileText, 
  LuShieldCheck,
  LuTriangleAlert,
  LuCheck
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const formatCurrency = (value) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
};

const formatHours = (mins) => {
  const numericValue = Number(mins || 0) / 60;
  return Number.isInteger(numericValue) ? String(numericValue) : numericValue.toFixed(2).replace(/\.?0+$/, '');
};

const EmployeeSalary = () => {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailModal, setDetailModal] = useState(null);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  useEffect(() => {
    fetchMyPayslips();
  }, [year]);

  const fetchMyPayslips = async () => {
    try {
      setLoading(true);
      const res = await api.get('/payslips/my', { params: { year } });
      setPayslips(res.data || []);
    } catch (err) {
      console.error('Error fetching employee payslips:', err);
    } finally {
      setLoading(false);
    }
  };

  const markAsReadAndOpen = async (p) => {
    if (p.status === 'unread') {
      try {
        await api.get(`/payslips/${p._id}`);
        // Locally update status so it doesn't stay bold
        setPayslips(payslips.map(ps => ps._id === p._id ? { ...ps, status: 'read' } : ps));
      } catch (err) {
        console.error('Failed to mark read', err);
      }
    }
    setDetailModal(p);
  };

  const [complaintText, setComplaintText] = useState('');
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const handleOpenModal = async (p) => {
    setShowComplaintForm(false);
    setComplaintText('');
    await markAsReadAndOpen(p);
  };

  const handleSendComplaint = async () => {
    if (!complaintText.trim()) {
      alert('Vui lòng nhập nội dung khiếu nại.');
      return;
    }
    setSubmittingComplaint(true);
    try {
      const res = await api.put(`/payslips/${detailModal._id}/complaint`, { complaintNote: complaintText });
      alert(res.data.message || 'Đã gửi khiếu nại thành công!');
      const updated = res.data.payslip;
      setDetailModal(updated);
      setPayslips(payslips.map(ps => ps._id === updated._id ? updated : ps));
      setShowComplaintForm(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi gửi khiếu nại');
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const totalReceived = payslips.reduce((sum, p) => sum + (p.dataSnapshot?.netSalary || 0), 0);

  const columns = [
    {
      header: 'Kỳ lương',
      key: 'month',
      render: (p) => (
        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
          Tháng {p.month}/{p.year}
        </span>
      )
    },
    {
      header: 'Lương cơ bản',
      key: 'basicSalary',
      render: (p) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)', fontSize: '13px' }}>
          {formatCurrency(p.dataSnapshot?.basicSalary)}
        </span>
      )
    },
    {
      header: 'Ngày công',
      key: 'workdays',
      render: (p) => {
        const snap = p.dataSnapshot || {};
        return (
          <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: '13px', color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--status-success-text)' }}>{(snap.actualWorkDays || 0) + (snap.paidLeaveDays || 0)}</strong> / {snap.standardWorkDays || 0}
          </span>
        );
      }
    },
    {
      header: 'Phụ cấp',
      key: 'allowance',
      render: (p) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)', fontSize: '13px' }}>
          {formatCurrency(p.dataSnapshot?.allowance)}
        </span>
      )
    },
    {
      header: 'Tổng thu nhập (Gross)',
      key: 'grossSalary',
      render: (p) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
          {formatCurrency(p.dataSnapshot?.grossSalary)}
        </span>
      )
    },
    {
      header: 'Khấu trừ & Phạt',
      key: 'deductions',
      render: (p) => {
        const snap = p.dataSnapshot || {};
        const totalDeductions = (snap.latePenalty || 0) + (snap.earlyLeavePenalty || 0) + (snap.insuranceDeduction || 0) + (snap.otherDeductions || 0);
        return (
          <span style={{ fontVariantNumeric: 'tabular-nums', color: totalDeductions > 0 ? 'var(--status-danger-text)' : 'var(--text-muted)', fontSize: '13px' }}>
            -{formatCurrency(totalDeductions)}
          </span>
        );
      }
    },
    {
      header: 'Thực lãnh (Net)',
      key: 'netSalary',
      render: (p) => (
        <strong style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--status-success-text)', fontSize: '13px' }}>
          {formatCurrency(p.dataSnapshot?.netSalary)}
        </strong>
      )
    },
    {
      header: 'Ngày phát hành',
      key: 'publishedAt',
      render: (p) => (
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {p.publishedAt ? new Date(p.publishedAt).toLocaleDateString('vi-VN') : '—'}
        </span>
      )
    },
    {
      header: 'Trạng thái',
      key: 'status',
      render: (p) => {
        const isUnread = p.status === 'unread';
        return (
          <StatusBadge 
            status={p.status === 'complained' ? 'dispute' : p.status === 'resolved' ? 'resolved' : isUnread ? 'pending' : 'approved'} 
            text={isUnread ? 'Chưa xem' : p.status === 'complained' ? 'Đang khiếu nại' : p.status === 'resolved' ? 'Đã giải quyết' : 'Đã xem'}
            size="sm" 
          />
        );
      }
    },
    {
      header: 'Chi tiết',
      key: 'actions',
      render: (p) => (
        <button 
          type="button"
          className="btn btn-primary" 
          style={{ padding: '3px 10px', fontSize: '11px', height: '26px' }} 
          onClick={() => handleOpenModal(p)}
        >
          Xem phiếu
        </button>
      )
    }
  ];

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. Header */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <LuFileText style={{ color: 'var(--brand-primary)' }} />
            Phiếu Lương Cá Nhân (My Payslips)
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Tra cứu chi tiết thu nhập, tiền làm thêm giờ (OT), bảo hiểm và các khoản khấu trừ
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select 
            className="form-select" 
            style={{ width: '100px', height: '32px', fontSize: '12px', padding: '4px 8px' }} 
            value={year} 
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[2024, 2025, 2026, 2027].map(y => (
              <option key={y} value={y}>Năm {y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. Operational 1-Line Stat Strip */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
          gap: '12px',
          background: 'var(--bg-surface)', 
          border: '1px solid var(--border-subtle)', 
          borderRadius: '8px', 
          padding: '12px 16px',
          marginBottom: '16px'
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Số phiếu lương năm {year}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {payslips.length} kỳ
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tổng thực lãnh năm {year}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {formatCurrency(totalReceived)}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tình trạng chi trả
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)', marginTop: '4px' }}>
            Đã phát hành & Khóa sổ
          </div>
        </div>
      </div>

      {/* 3. Dense Data Table */}
      <DataTable 
        columns={columns}
        data={payslips}
        loading={loading}
        emptyTitle={`Chưa có phiếu lương nào trong năm ${year}`}
        emptyDescription="Phiếu lương sẽ tự động hiển thị sau khi phòng Kế toán / HR duyệt và phát hành."
      />

      {/* 4. Financial Document Payslip Modal */}
      <Modal
        isOpen={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Phiếu Lương Điện Tử — Tháng ${detailModal.month}/${detailModal.year}` : 'Chi tiết phiếu lương'}
        maxWidth="520px"
      >
        {detailModal && (
          <div>
            {/* Header Document Strip */}
            <div style={{ padding: '12px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', borderRadius: '6px', marginBottom: '14px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Họ và tên:</span>
                <strong style={{ color: 'var(--text-primary)' }}>{detailModal.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Chức vụ & Phòng ban:</span>
                <span>{detailModal.position || 'Nhân viên'} • {detailModal.department || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Ngày phát hành:</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{detailModal.publishedAt ? new Date(detailModal.publishedAt).toLocaleDateString('vi-VN') : '—'}</span>
              </div>
            </div>

            {/* Complaint Alerts */}
            {detailModal.status === 'complained' && (
              <div style={{ padding: '10px 12px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '6px', marginBottom: '14px', fontSize: '12px' }}>
                <div style={{ fontWeight: 600, color: 'var(--status-danger-text)', marginBottom: '2px' }}>⚠️ Đang khiếu nại:</div>
                <div style={{ color: 'var(--text-primary)' }}>"{detailModal.complaintNote}"</div>
              </div>
            )}

            {detailModal.status === 'resolved' && (
              <div style={{ padding: '10px 12px', background: 'var(--status-success-bg)', border: '1px solid var(--status-success-border)', borderRadius: '6px', marginBottom: '14px', fontSize: '12px' }}>
                <div style={{ fontWeight: 600, color: 'var(--status-success-text)', marginBottom: '2px' }}>✅ Khiếu nại đã giải quyết:</div>
                <div style={{ marginBottom: '2px', color: 'var(--text-secondary)' }}><strong>Khiếu nại:</strong> "{detailModal.complaintNote}"</div>
                <div style={{ color: 'var(--status-success-text)' }}><strong>Phản hồi kế toán:</strong> "{detailModal.resolutionNote}"</div>
              </div>
            )}

            {/* Financial Details */}
            <div style={{ fontSize: '13px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                1. Thu nhập (Gross Earnings)
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Lương cơ bản (Hợp đồng):</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(detailModal.dataSnapshot?.basicSalary)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Phụ cấp chức vụ / cố định:</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(detailModal.dataSnapshot?.allowance)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Lương ngày công ({detailModal.dataSnapshot?.actualWorkDays + detailModal.dataSnapshot?.paidLeaveDays}/{detailModal.dataSnapshot?.standardWorkDays} ngày):</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency((detailModal.dataSnapshot?.grossSalary || 0) - (detailModal.dataSnapshot?.allowance || 0) - (detailModal.dataSnapshot?.overtimePay || 0) - (detailModal.dataSnapshot?.bonus || 0))}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Làm thêm giờ OT ({formatHours(detailModal.dataSnapshot?.overtimeMinutes)}h):</span>
                <span style={{ color: 'var(--status-success-text)', fontVariantNumeric: 'tabular-nums' }}>+{formatCurrency(detailModal.dataSnapshot?.overtimePay)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Thưởng bổ sung:</span>
                <span style={{ color: 'var(--status-success-text)', fontVariantNumeric: 'tabular-nums' }}>+{formatCurrency(detailModal.dataSnapshot?.bonus)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontWeight: 600, color: 'var(--text-primary)' }}>
                <span>Tổng thu nhập Gross:</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(detailModal.dataSnapshot?.grossSalary)}</span>
              </div>

              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', margin: '14px 0 6px 0' }}>
                2. Các khoản khấu trừ & Phạt
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Phạt đi trễ:</span>
                <span style={{ color: 'var(--status-danger-text)', fontVariantNumeric: 'tabular-nums' }}>-{formatCurrency(detailModal.dataSnapshot?.latePenalty)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Phạt về sớm:</span>
                <span style={{ color: 'var(--status-danger-text)', fontVariantNumeric: 'tabular-nums' }}>-{formatCurrency(detailModal.dataSnapshot?.earlyLeavePenalty)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Đóng BHXH / BHYT / BHTN:</span>
                <span style={{ color: 'var(--status-danger-text)', fontVariantNumeric: 'tabular-nums' }}>-{formatCurrency(detailModal.dataSnapshot?.insuranceDeduction)}</span>
              </div>

              {/* Net Salary Highlight */}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0 6px 0', marginTop: '10px', fontWeight: 700, fontSize: '16px', borderTop: '2px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-primary)' }}>Thực lãnh (Net Salary):</span>
                <span style={{ color: 'var(--status-success-text)', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(detailModal.dataSnapshot?.netSalary)}</span>
              </div>
            </div>

            {/* In-Modal Complaint Form */}
            {showComplaintForm && (
              <div style={{ marginTop: '14px', padding: '12px', border: '1px solid var(--brand-primary)', borderRadius: '6px', background: 'var(--bg-canvas)' }}>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--brand-primary)' }}>
                  Gửi khiếu nại / thắc mắc về phiếu lương:
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="Ghi rõ thắc mắc về số ngày công, tiền OT, mức phạt hoặc khấu trừ..."
                  value={complaintText}
                  onChange={(e) => setComplaintText(e.target.value)}
                  style={{ marginBottom: '8px' }}
                />
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" style={{ padding: '3px 10px', fontSize: '12px' }} onClick={() => setShowComplaintForm(false)}>
                    Hủy
                  </button>
                  <button type="button" className="btn btn-danger" style={{ padding: '3px 10px', fontSize: '12px' }} onClick={handleSendComplaint} disabled={submittingComplaint}>
                    {submittingComplaint ? 'Đang gửi...' : 'Gửi khiếu nại'}
                  </button>
                </div>
              </div>
            )}

            {/* Footer Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                {!showComplaintForm && detailModal.status !== 'complained' && detailModal.status !== 'resolved' && (
                  <button 
                    type="button" 
                    className="btn btn-danger" 
                    style={{ padding: '4px 10px', fontSize: '12px' }} 
                    onClick={() => setShowComplaintForm(true)}
                  >
                    Khiếu nại phiếu lương
                  </button>
                )}
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => setDetailModal(null)} style={{ fontSize: '13px' }}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default EmployeeSalary;
