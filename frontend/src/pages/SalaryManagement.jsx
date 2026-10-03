import React, { useState, useEffect } from 'react';
import { 
  LuDollarSign, 
  LuPlay, 
  LuCheck, 
  LuCreditCard, 
  LuPencil, 
  LuLock, 
  LuSend, 
  LuTriangleAlert, 
  LuDownload, 
  LuMessageSquare,
  LuFileText,
  LuShieldCheck,
  LuClock
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const formatCurrency = (value) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
};

const formatHours = (mins) => {
  const numericValue = Number(mins || 0) / 60;
  return Number.isInteger(numericValue) ? String(numericValue) : numericValue.toFixed(2).replace(/\.?0+$/, '');
};

const SalaryManagement = () => {
  const { user } = useAuth();
  const [salaries, setSalaries] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [lockingAll, setLockingAll] = useState(false);
  const [publishingAll, setPublishingAll] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  
  const [editModal, setEditModal] = useState(null);
  const [bonusInput, setBonusInput] = useState(0);
  const [failedEmployees, setFailedEmployees] = useState([]);

  // Resolve complaint modal state
  const [resolveModal, setResolveModal] = useState(null);
  const [resolutionText, setResolutionText] = useState('');
  const [resolving, setResolving] = useState(false);

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const hasManageSalaryPermission = user?.permissions?.includes('manage_salary') || user?.role === 'admin';

  useEffect(() => {
    fetchSalaries();
    fetchPayslips();
  }, [month, year]);

  const fetchSalaries = async () => {
    try {
      setLoading(true);
      const res = await api.get('/salary', { params: { month, year } });
      setSalaries(res.data || []);
    } catch (err) {
      console.error('Error fetching salaries:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPayslips = async () => {
    try {
      const res = await api.get('/payslips', { params: { month, year } });
      setPayslips(res.data || []);
    } catch (err) {
      console.error('Error fetching payslips:', err);
    }
  };

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const res = await api.get('/salary/export', {
        params: { month, year },
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `BangLuong_Thang_${month}_${year}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xuất bảng lương CSV!');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCalculateAll = async () => {
    if (!window.confirm(`Tính lương toàn bộ nhân viên cho tháng ${month}/${year}?`)) return;
    setCalculating(true);
    setFailedEmployees([]);
    try {
      const res = await api.post('/salary/calculate-all', { month, year });
      if (res.data.failedEmployees && res.data.failedEmployees.length > 0) {
        setFailedEmployees(res.data.failedEmployees);
      }
      alert(res.data.message);
      fetchSalaries();
      fetchPayslips();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi tính lương!');
    } finally {
      setCalculating(false);
    }
  };

  const handleLockAll = async () => {
    if (!window.confirm(`Khóa tất cả bảng lương Draft trong tháng ${month}/${year}? Sau khi khóa sẽ không thể tính lại.`)) return;
    setLockingAll(true);
    try {
      const res = await api.post('/salary/lock-all', { month, year });
      alert(res.data.message);
      fetchSalaries();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi khóa lương!');
    } finally {
      setLockingAll(false);
    }
  };

  const handlePublishAll = async () => {
    if (!window.confirm(`Phát hành tất cả phiếu lương Locked trong tháng ${month}/${year}? Thao tác này sẽ tạo Payslip snapshot.`)) return;
    setPublishingAll(true);
    try {
      const res = await api.post('/salary/publish-all', { month, year });
      alert(res.data.message);
      fetchSalaries();
      fetchPayslips();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi phát hành lương!');
    } finally {
      setPublishingAll(false);
    }
  };

  const handleLockSingle = async (id) => {
    try {
      const res = await api.post(`/salary/${id}/lock`);
      alert(res.data.message);
      fetchSalaries();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khóa lương!');
    }
  };

  const handlePublishSingle = async (id) => {
    try {
      const res = await api.post(`/salary/${id}/publish`);
      alert(res.data.message);
      fetchSalaries();
      fetchPayslips();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi phát hành lương!');
    }
  };

  const handleSaveBonus = async () => {
    try {
      await api.patch(`/salary/${editModal._id}/bonus`, { bonus: Number(bonusInput) });
      setEditModal(null);
      fetchSalaries();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi cập nhật thưởng!');
    }
  };

  const handleOpenResolveModal = (p) => {
    setResolveModal(p);
    setResolutionText(p.resolutionNote || '');
  };

  const handleSaveResolution = async () => {
    if (!resolutionText.trim()) {
      alert('Vui lòng nhập nội dung giải quyết/phản hồi.');
      return;
    }
    setResolving(true);
    try {
      const res = await api.put(`/payslips/${resolveModal._id}/resolve`, { resolutionNote: resolutionText });
      alert(res.data.message || 'Đã giải quyết khiếu nại thành công!');
      setResolveModal(null);
      fetchPayslips();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi giải quyết khiếu nại!');
    } finally {
      setResolving(false);
    }
  };

  const complainedPayslips = payslips.filter(p => p.status === 'complained');
  const resolvedPayslips = payslips.filter(p => p.status === 'resolved');

  // Columns for main salary table
  const columns = [
    {
      header: 'Nhân viên & Phòng ban',
      key: 'employee',
      render: (s) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{s.userId?.name || '—'}</strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {s.userId?.department?.name || s.userId?.department || 'Chưa gán phòng'}
          </span>
        </div>
      )
    },
    {
      header: 'Lương CB & Phụ cấp',
      key: 'baseAllowance',
      render: (s) => (
        <div style={{ fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(s.basicSalary)}</strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            PC: {formatCurrency(s.allowance)}
          </div>
        </div>
      )
    },
    {
      header: 'Ngày công (Thực/Phép/Ko Lương/Chuẩn)',
      key: 'workdays',
      render: (s) => (
        <div style={{ fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ color: 'var(--status-success-text)', fontWeight: 600 }}>{s.actualWorkDays}</span> / 
          <span style={{ color: 'var(--status-info-text)', fontWeight: 600 }}> {s.paidLeaveDays}</span> / 
          <span style={{ color: 'var(--status-danger-text)', fontWeight: 600 }}> {s.unpaidLeaveDays}</span> / 
          <span style={{ color: 'var(--text-muted)' }}> {s.standardWorkDays}</span>
        </div>
      )
    },
    {
      header: 'Tăng ca OT',
      key: 'overtime',
      render: (s) => (
        <div style={{ fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          <div>{formatHours(s.overtimeMinutes)}h</div>
          <div style={{ fontSize: '11px', color: 'var(--status-success-text)', fontWeight: 500 }}>
            +{formatCurrency(s.overtimePay)}
          </div>
        </div>
      )
    },
    {
      header: 'Phạt trễ/sớm & BHXH',
      key: 'deductions',
      render: (s) => {
        const hasPenalty = s.latePenalty > 0 || s.earlyLeavePenalty > 0;
        return (
          <div style={{ fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>
            {s.latePenalty > 0 && <div style={{ color: 'var(--status-danger-text)' }}>Trễ: -{formatCurrency(s.latePenalty)}</div>}
            {s.earlyLeavePenalty > 0 && <div style={{ color: 'var(--status-warning-text)' }}>Sớm: -{formatCurrency(s.earlyLeavePenalty)}</div>}
            {!hasPenalty && <div style={{ color: 'var(--text-muted)' }}>Phạt: 0 đ</div>}
            <div style={{ color: 'var(--status-danger-text)', fontSize: '11px' }}>
              BH: -{formatCurrency(s.insuranceDeduction)}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Thưởng',
      key: 'bonus',
      render: (s) => (
        <span style={{ fontWeight: 500, color: s.bonus > 0 ? 'var(--status-success-text)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
          +{formatCurrency(s.bonus)}
        </span>
      )
    },
    {
      header: 'Gross / Net Salary',
      key: 'grossNet',
      render: (s) => (
        <div style={{ fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{formatCurrency(s.grossSalary)}</div>
          <strong style={{ color: 'var(--brand-primary)', fontSize: '13px' }}>{formatCurrency(s.netSalary)}</strong>
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'status',
      render: (s) => <StatusBadge status={s.status} size="sm" />
    },
    ...(hasManageSalaryPermission ? [{
      header: 'Thao tác',
      key: 'actions',
      render: (s) => (
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          {(s.status === 'draft' || s.status === 'pending') && (
            <>
              <button 
                type="button"
                className="btn btn-primary" 
                style={{ padding: '3px 8px', fontSize: '11px', height: '26px' }} 
                onClick={() => handleLockSingle(s._id)}
              >
                Khóa
              </button>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ padding: '3px 8px', fontSize: '11px', height: '26px' }} 
                title="Chỉnh sửa thưởng" 
                onClick={() => { setEditModal(s); setBonusInput(s.bonus || 0); }}
              >
                <LuPencil size={12} />
              </button>
            </>
          )}
          {s.status === 'locked' && (
            <button 
              type="button"
              className="btn btn-primary" 
              style={{ padding: '3px 8px', fontSize: '11px', height: '26px', background: 'var(--status-success-text)', borderColor: 'var(--status-success-text)' }} 
              onClick={() => handlePublishSingle(s._id)}
            >
              Phát hành
            </button>
          )}
        </div>
      )
    }] : [])
  ];

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. Header & Period Filter Toolbar */}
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
            <LuDollarSign style={{ color: 'var(--brand-primary)' }} />
            Quản trị Bảng lương (Payroll Management)
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Tính toán công tự động, khóa sổ lương, phát hành phiếu lương và xử lý khiếu nại
          </p>
        </div>

        {/* Action Controls & Month/Year Switcher */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select 
            className="form-select" 
            style={{ width: '80px', height: '32px', fontSize: '12px', padding: '4px 8px' }} 
            value={month} 
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
            ))}
          </select>
          <select 
            className="form-select" 
            style={{ width: '85px', height: '32px', fontSize: '12px', padding: '4px 8px' }} 
            value={year} 
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[2024, 2025, 2026, 2027].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <button 
            type="button"
            className="btn btn-secondary" 
            style={{ height: '32px', padding: '4px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }} 
            onClick={handleExportCsv} 
            disabled={exportingCsv}
          >
            <LuDownload size={14} />
            <span>{exportingCsv ? 'Đang xuất...' : 'Xuất CSV'}</span>
          </button>

          {hasManageSalaryPermission && (
            <>
              <button 
                type="button"
                className="btn btn-primary" 
                style={{ height: '32px', padding: '4px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }} 
                onClick={handleCalculateAll} 
                disabled={calculating}
              >
                <LuPlay size={14} />
                <span>{calculating ? 'Đang tính...' : 'Tính tất cả'}</span>
              </button>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ height: '32px', padding: '4px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }} 
                onClick={handleLockAll} 
                disabled={lockingAll}
              >
                <LuLock size={14} />
                <span>{lockingAll ? 'Đang khóa...' : 'Khóa sổ'}</span>
              </button>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ height: '32px', padding: '4px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }} 
                onClick={handlePublishAll} 
                disabled={publishingAll}
              >
                <LuSend size={14} />
                <span>{publishingAll ? 'Đang phát hành...' : 'Phát hành'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Warning banner for failed employees */}
      {failedEmployees.length > 0 && (
        <div style={{ padding: '12px 16px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '8px', marginBottom: '16px' }}>
          <h4 style={{ color: 'var(--status-danger-text)', margin: '0 0 8px 0', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <LuTriangleAlert size={16} /> Có {failedEmployees.length} nhân viên lỗi khi tính lương:
          </h4>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '12px', color: 'var(--text-secondary)' }}>
            {failedEmployees.map((emp, idx) => (
              <li key={idx} style={{ marginBottom: '2px' }}>
                <strong style={{ color: 'var(--text-primary)' }}>{emp.name}</strong> — {emp.error}
              </li>
            ))}
          </ul>
        </div>
      )}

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
            Bản ghi lương tháng {month}/{year}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {salaries.length} người
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Đã khóa sổ (Locked)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-info-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {salaries.filter(s => s.status === 'locked').length}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Đã phát hành (Published)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {salaries.filter(s => s.status === 'published').length}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tổng thực lãnh (Net Payroll)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {formatCurrency(salaries.reduce((sum, s) => sum + (s.netSalary || 0), 0))}
          </div>
        </div>
      </div>

      {/* 3. Main Dense Salary Table */}
      <div style={{ marginBottom: '24px' }}>
        <DataTable 
          columns={columns}
          data={salaries}
          loading={loading}
          emptyTitle={`Chưa có dữ liệu bảng lương tháng ${month}/${year}`}
          emptyDescription="Nhấn 'Tính tất cả' để hệ thống tự động tổng hợp công và tính bảng lương."
        />
      </div>

      {/* 4. Payslip Complaints Section */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
            <LuMessageSquare style={{ color: complainedPayslips.length > 0 ? 'var(--status-danger-text)' : 'var(--brand-primary)' }} />
            Xử lý Khiếu nại Phiếu lương ({complainedPayslips.length} đơn đang chờ giải quyết)
          </h3>
        </div>

        {complainedPayslips.length > 0 || resolvedPayslips.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', background: 'var(--bg-elevated)' }}>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nhân viên</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Phòng ban</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nội dung khiếu nại</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Thời gian gửi</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Trạng thái</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Phản hồi / Giải quyết</th>
                  <th style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {complainedPayslips.map((p) => (
                  <tr key={p._id} style={{ borderBottom: '1px solid var(--border-subtle)', background: 'rgba(239, 68, 68, 0.03)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{p.department}</td>
                    <td style={{ padding: '10px 12px', maxWidth: '280px', color: 'var(--status-danger-text)', fontWeight: 500 }}>"{p.complaintNote}"</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {p.complaintAt ? new Date(p.complaintAt).toLocaleString('vi-VN') : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <StatusBadge status="dispute" text="Đang khiếu nại" size="sm" />
                    </td>
                    <td style={{ padding: '10px 12px', fontStyle: 'italic', color: 'var(--text-muted)', fontSize: '12px' }}>Chưa có phản hồi</td>
                    <td style={{ padding: '10px 12px' }}>
                      <button 
                        type="button"
                        className="btn btn-primary" 
                        style={{ padding: '4px 10px', fontSize: '12px' }} 
                        onClick={() => handleOpenResolveModal(p)}
                      >
                        Xử lý / Trả lời
                      </button>
                    </td>
                  </tr>
                ))}
                {resolvedPayslips.map((p) => (
                  <tr key={p._id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{p.department}</td>
                    <td style={{ padding: '10px 12px', maxWidth: '260px', color: 'var(--text-secondary)' }}>"{p.complaintNote}"</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {p.complaintAt ? new Date(p.complaintAt).toLocaleString('vi-VN') : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <StatusBadge status="resolved" text="Đã giải quyết" size="sm" />
                    </td>
                    <td style={{ padding: '10px 12px', maxWidth: '280px', color: 'var(--status-success-text)', fontSize: '12px' }}>
                      "{p.resolutionNote}"
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <button 
                        type="button"
                        className="btn btn-secondary" 
                        style={{ padding: '4px 10px', fontSize: '12px' }} 
                        onClick={() => handleOpenResolveModal(p)}
                      >
                        Sửa phản hồi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            Không có khiếu nại phiếu lương nào trong tháng {month}/{year}.
          </div>
        )}
      </div>

      {/* 5. Modal: Edit Bonus */}
      <Modal
        isOpen={Boolean(editModal)}
        onClose={() => setEditModal(null)}
        title="Chỉnh sửa tiền thưởng"
        subtitle={`Nhân viên: ${editModal?.userId?.name || ''}`}
        maxWidth="420px"
      >
        <div style={{ padding: '4px 0' }}>
          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Tiền thưởng bổ sung (VNĐ)
            </label>
            <input 
              className="form-input" 
              type="number" 
              min="0" 
              value={bonusInput} 
              onChange={(e) => setBonusInput(e.target.value)} 
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditModal(null)} style={{ fontSize: '13px' }}>
              Hủy
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSaveBonus} style={{ fontSize: '13px' }}>
              Lưu tiền thưởng
            </button>
          </div>
        </div>
      </Modal>

      {/* 6. Modal: Resolve Complaint */}
      <Modal
        isOpen={Boolean(resolveModal)}
        onClose={() => setResolveModal(null)}
        title="Phản hồi & Giải quyết khiếu nại"
        subtitle={resolveModal ? `${resolveModal.name} — Phòng ${resolveModal.department}` : ''}
        maxWidth="500px"
      >
        {resolveModal && (
          <div>
            <div style={{ padding: '12px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', borderRadius: '6px', marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--status-danger-text)', fontWeight: 600, marginBottom: '2px' }}>
                Ý kiến khiếu nại của nhân viên:
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-primary)' }}>"{resolveModal.complaintNote}"</div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Nội dung phản hồi / Phương án giải quyết của Kế toán:
              </label>
              <textarea
                className="form-input"
                rows="4"
                placeholder="Ví dụ: Đã kiểm tra lại dữ liệu quẹt thẻ và điều chỉnh bù lương vào kỳ tới / Giữ nguyên do vắng không phép..."
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setResolveModal(null)} style={{ fontSize: '13px' }}>
                Hủy
              </button>
              <button 
                type="button" 
                className="btn btn-primary" 
                onClick={handleSaveResolution} 
                disabled={resolving}
                style={{ fontSize: '13px' }}
              >
                {resolving ? 'Đang lưu...' : 'Xác nhận giải quyết'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SalaryManagement;
