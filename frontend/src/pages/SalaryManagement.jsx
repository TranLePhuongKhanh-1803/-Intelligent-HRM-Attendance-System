import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  LuDollarSign, 
  LuPlay, 
  LuCheck, 
  LuPencil, 
  LuLock, 
  LuSend, 
  LuTriangleAlert, 
  LuDownload, 
  LuMessageSquare,
  LuFileText,
  LuShieldCheck,
  LuClock,
  LuSearch,
  LuBuilding2,
  LuChartBar,
  LuAward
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

const SalaryManagement = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [salaries, setSalaries] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [lockingAll, setLockingAll] = useState(false);
  const [publishingAll, setPublishingAll] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const [editModal, setEditModal] = useState(null);
  const [bonusInput, setBonusInput] = useState(0);
  const [otherDeductionsInput, setOtherDeductionsInput] = useState(0);
  const [failedEmployees, setFailedEmployees] = useState([]);

  // Resolve complaint modal state
  const [resolveModal, setResolveModal] = useState(null);
  const [resolutionText, setResolutionText] = useState('');
  const [resolving, setResolving] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [complaintFilter, setComplaintFilter] = useState('ALL'); // 'ALL' | 'complained' | 'resolved'

  // Active Mode & Payroll Step
  // mode: 'period' (Quản lý kỳ lương) | 'complaints' (Khiếu nại bảng lương) | 'report' (Báo cáo tiền lương)
  const [activeMode, setActiveMode] = useState('period');
  // step inside 'period': 'calculate' | 'adjustments' | 'lock' | 'publish'
  const [activeStep, setActiveStep] = useState('calculate');

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isSuperAdmin = user?.role === 'admin';
  const isAccounting = !isSuperAdmin && ((user?.role === 'manager' && (deptName === 'Accounting' || deptName?.toLowerCase()?.includes('kế toán') || deptName?.toLowerCase()?.includes('accounting'))) || user?.permissions?.includes('manage_salary'));
  const canAccessSalary = isAccounting || isSuperAdmin;
  const hasManageSalaryPermission = isAccounting;

  // Sync URL query params (including legacy URLs) with activeMode & activeStep
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const view = params.get('view');
    const tab = params.get('tab');
    const action = params.get('action');
    const step = params.get('step');

    if (view === 'report') {
      setActiveMode('report');
      setStatusFilter('ALL');
    } else if (tab === 'complaints') {
      setActiveMode('complaints');
    } else {
      setActiveMode('period');
      const targetStep = step || action || (tab === 'adjustments' ? 'adjustments' : 'calculate');
      if (['calculate', 'adjustments', 'lock', 'publish'].includes(targetStep)) {
        setActiveStep(targetStep);
      } else {
        setActiveStep('calculate');
      }
    }
  }, [location.search]);

  useEffect(() => {
    fetchSalaries();
    fetchPayslips();
  }, [month, year]);

  const handleSelectStep = (stepKey) => {
    setActiveMode('period');
    setActiveStep(stepKey);
    navigate(`/admin/salary?step=${stepKey}`, { replace: true });
  };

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
    const pendingApproveCount = draftCount + lockedCount;
    if (pendingApproveCount === 0) {
      return alert('Tất cả bảng lương trong kỳ này đã được duyệt và phát hành!');
    }
    if (!window.confirm(`Duyệt nhanh & Phát hành toàn bộ ${pendingApproveCount} bảng lương trong tháng ${month}/${year}? Thao tác này sẽ chốt sổ và gửi phiếu lương điện tử tới toàn bộ nhân viên.`)) return;
    setPublishingAll(true);
    try {
      const res = await api.post('/salary/publish-all', { month, year });
      alert(res.data.message);
      fetchSalaries();
      fetchPayslips();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi duyệt & phát hành lương!');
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
      await api.patch(`/salary/${editModal._id}/bonus`, {
        bonus: Number(bonusInput) || 0,
        otherDeductions: Number(otherDeductionsInput) || 0
      });
      setEditModal(null);
      fetchSalaries();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi cập nhật thưởng & khấu trừ!');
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

  // Available departments for filtering
  const availableDepartments = useMemo(() => {
    const depts = new Set();
    salaries.forEach(s => {
      const d = s.userId?.department?.name || s.userId?.department;
      if (d && typeof d === 'string') depts.add(d);
    });
    return Array.from(depts);
  }, [salaries]);

  // Filtered salaries based on search, department, status, and active step
  const filteredSalaries = useMemo(() => {
    return salaries.filter(s => {
      const empName = s.userId?.name || '';
      const empDept = s.userId?.department?.name || s.userId?.department || '';
      const matchSearch =
        !searchTerm ||
        empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        empDept.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDept = deptFilter === 'ALL' || empDept === deptFilter;
      const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
      return matchSearch && matchDept && matchStatus;
    });
  }, [salaries, searchTerm, deptFilter, statusFilter]);

  // Summary metrics
  const draftCount = salaries.filter(s => s.status === 'draft' || s.status === 'pending').length;
  const lockedCount = salaries.filter(s => s.status === 'locked').length;
  const publishedCount = salaries.filter(s => s.status === 'published').length;
  const totalGross = salaries.reduce((sum, s) => sum + (s.grossSalary || 0), 0);
  const totalNet = salaries.reduce((sum, s) => sum + (s.netSalary || 0), 0);
  const totalBonusAndOt = salaries.reduce((sum, s) => sum + (s.bonus || 0) + (s.overtimePay || 0) + (s.allowance || 0), 0);
  const totalDeductions = salaries.reduce((sum, s) => sum + (s.insuranceDeduction || 0) + (s.latePenalty || 0) + (s.earlyLeavePenalty || 0) + (s.otherDeductions || 0), 0);

  // Department-by-department report summary
  const deptReportSummary = useMemo(() => {
    const map = {};
    salaries.forEach(s => {
      const d = s.userId?.department?.name || s.userId?.department || 'Chưa phân bổ';
      if (!map[d]) {
        map[d] = {
          department: d,
          headcount: 0,
          baseAndAllowance: 0,
          otAndBonus: 0,
          deductions: 0,
          netTotal: 0
        };
      }
      map[d].headcount += 1;
      map[d].baseAndAllowance += (s.basicSalary || 0) + (s.allowance || 0);
      map[d].otAndBonus += (s.overtimePay || 0) + (s.bonus || 0);
      map[d].deductions += (s.insuranceDeduction || 0) + (s.latePenalty || 0) + (s.earlyLeavePenalty || 0) + (s.otherDeductions || 0);
      map[d].netTotal += (s.netSalary || 0);
    });
    return Object.values(map).sort((a, b) => b.netTotal - a.netTotal);
  }, [salaries]);

  // Complaints lists
  const complainedPayslips = payslips.filter(p => p.status === 'complained');
  const resolvedPayslips = payslips.filter(p => p.status === 'resolved');
  const allComplaintItems = useMemo(() => {
    const combined = [...complainedPayslips, ...resolvedPayslips];
    return combined.filter(p => {
      const matchSearch =
        !searchTerm ||
        (p.name && p.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.department && p.department.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.complaintNote && p.complaintNote.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus = complaintFilter === 'ALL' || p.status === complaintFilter;
      return matchSearch && matchStatus;
    });
  }, [complainedPayslips, resolvedPayslips, searchTerm, complaintFilter]);

  // Columns for main salary table
  const columns = [
    {
      header: 'Nhân viên & Phòng ban',
      key: 'employee',
      render: (s) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{s.userId?.name || '—'}</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
            {s.userId?.employeeCode && (
              <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--brand-primary)', background: 'rgba(59, 130, 246, 0.1)', padding: '0 5px', borderRadius: '4px' }}>
                {s.userId.employeeCode}
              </span>
            )}
            <span>{s.userId?.department?.name || s.userId?.department || 'Chưa gán phòng'}</span>
          </div>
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
        const hasPenalty = s.latePenalty > 0 || s.earlyLeavePenalty > 0 || s.otherDeductions > 0;
        return (
          <div style={{ fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>
            {s.latePenalty > 0 && <div style={{ color: 'var(--status-danger-text)' }}>Trễ: -{formatCurrency(s.latePenalty)}</div>}
            {s.earlyLeavePenalty > 0 && <div style={{ color: 'var(--status-warning-text)' }}>Sớm: -{formatCurrency(s.earlyLeavePenalty)}</div>}
            {s.otherDeductions > 0 && <div style={{ color: 'var(--status-danger-text)' }}>Khác: -{formatCurrency(s.otherDeductions)}</div>}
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
        <div style={{ fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
          <span style={{ fontWeight: 600, color: s.bonus > 0 ? 'var(--status-success-text)' : 'var(--text-muted)' }}>
            +{formatCurrency(s.bonus)}
          </span>
          {s.bonus > 0 && (
            <div style={{ fontSize: '10.5px', color: 'var(--status-success-text)', fontWeight: 500 }}>
              ★ Đã cộng thưởng HR duyệt
            </div>
          )}
        </div>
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
    ...((isAccounting || isSuperAdmin) && activeMode !== 'report' ? [{
      header: 'Thao tác',
      key: 'actions',
      render: (s) => (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {/* Super Admin: Chỉ thực hiện Duyệt bảng lương */}
          {isSuperAdmin && (
            <>
              {s.status !== 'published' ? (
                <button 
                  type="button"
                  className="btn btn-primary" 
                  style={{ padding: '3px 10px', fontSize: '11px', height: '26px', background: '#10b981', borderColor: '#10b981' }} 
                  onClick={() => handlePublishSingle(s._id)}
                  title="Duyệt & phát hành phiếu lương này"
                >
                  Duyệt
                </button>
              ) : (
                <span style={{ fontSize: '11px', color: 'var(--status-success-text)', fontWeight: 600 }}>
                  Đã duyệt
                </span>
              )}
            </>
          )}

          {/* Trưởng phòng Kế toán: Tính lương, Điều chỉnh thưởng/khấu trừ & Khóa sổ trình Admin duyệt */}
          {isAccounting && (
            <>
              {(s.status === 'draft' || s.status === 'pending') && (
                <>
                  <button 
                    type="button"
                    className="btn btn-secondary" 
                    style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }} 
                    title="Điều chỉnh thưởng & khấu trừ" 
                    onClick={() => {
                      setEditModal(s);
                      setBonusInput(s.bonus || 0);
                      setOtherDeductionsInput(s.otherDeductions || 0);
                    }}
                  >
                    <LuPencil size={12} />
                    <span>Điều chỉnh</span>
                  </button>
                  <button 
                    type="button"
                    className="btn btn-primary" 
                    style={{ padding: '3px 8px', fontSize: '11px', height: '26px' }} 
                    onClick={() => handleLockSingle(s._id)}
                    title="Khóa sổ để trình Admin phê duyệt"
                  >
                    Khóa sổ
                  </button>
                </>
              )}
              {s.status === 'locked' && (
                <span style={{ fontSize: '11px', color: '#0ea5e9', fontWeight: 600 }}>
                  Chờ Admin duyệt
                </span>
              )}
              {s.status === 'published' && (
                <span style={{ fontSize: '11px', color: 'var(--status-success-text)', fontWeight: 600 }}>
                  Đã phát hành
                </span>
              )}
            </>
          )}
        </div>
      )
    }] : [])
  ];

  // Shared Filter Toolbar for Salary Table
  const salaryFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input
          type="text"
          className="form-input"
          placeholder="Tìm kiếm tên nhân viên, phòng ban..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      {availableDepartments.length > 0 && (
        <select
          className="form-select"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
        >
          <option value="ALL">Tất cả phòng ban</option>
          {availableDepartments.map(dept => (
            <option key={dept} value={dept}>{dept}</option>
          ))}
        </select>
      )}

      <select
        className="form-select"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="draft">Bản nháp (Draft)</option>
        <option value="locked">Đã khóa sổ (Locked)</option>
        <option value="published">Đã phát hành (Published)</option>
      </select>
    </div>
  );

  if (!canAccessSalary) {
    return (
      <div className="page-container" style={{ padding: '40px 24px', textAlign: 'center', width: '100%' }}>
        <div style={{ maxWidth: '520px', margin: '60px auto 0', background: 'var(--bg-card, #111827)', padding: '36px 28px', borderRadius: '12px', border: '1px solid var(--border-color, #1e293b)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <LuTriangleAlert size={28} />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary, #f8fafc)', marginBottom: '8px' }}>
            Quyền truy cập bị giới hạn
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6, marginBottom: '24px' }}>
            Chức năng <strong>Bảng lương & Báo cáo Quỹ lương</strong> chỉ dành cho <strong>Trưởng phòng Kế toán</strong> và <strong>Super Admin</strong>. Tài khoản của bạn không có thẩm quyền truy cập dữ liệu bảo mật này.
          </p>
          <button 
            type="button" 
            className="btn btn-primary"
            onClick={() => window.location.href = (user?.role === 'employee' ? '/employee/dashboard' : '/manager/dashboard')}
            style={{ fontSize: '13px', padding: '8px 18px' }}
          >
            Quay lại Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <div className="saas-hero-badge">
              <LuDollarSign size={12} />
              <span>
                {activeMode === 'report'
                  ? 'Báo Cáo & Phân Tích Quỹ Lương Toàn Công Ty'
                  : activeMode === 'complaints'
                  ? 'Đối Soát & Giải Quyết Khiếu Nại Phiếu Lương'
                  : 'Hệ Thống Tiền Lương & Quyết Toán Thu Nhập'}
              </span>
            </div>
            <h1 className="saas-hero-title">
              {activeMode === 'report'
                ? `Báo cáo tiền lương — Tháng ${month}/${year}`
                : activeMode === 'complaints'
                ? `Khiếu nại bảng lương — Tháng ${month}/${year}`
                : isSuperAdmin
                ? `Báo cáo tổng hợp bảng lương — Tháng ${month}/${year}`
                : `Quản lý kỳ lương — Tháng ${month}/${year}`}
            </h1>
            <p className="saas-hero-subtitle">
              {activeMode === 'report'
                ? 'Tổng hợp chi phí lương, phụ cấp, tăng ca OT, khấu trừ bảo hiểm theo từng phòng ban và xuất báo cáo Excel/CSV.'
                : activeMode === 'complaints'
                ? 'Tiếp nhận, đối soát dữ liệu chấm công và phản hồi các khiếu nại phiếu lương từ nhân viên toàn công ty.'
                : 'Quy trình 4 bước chuẩn hóa: Tính toán bảng lương, Điều chỉnh thưởng & khấu trừ, Khóa sổ và Công bố phiếu lương.'}
            </p>
          </div>

          {/* Action Controls & Month/Year Switcher */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select 
              className="form-select" 
              style={{ width: 'auto', minWidth: '95px', height: '34px', fontSize: '12.5px' }} 
              value={month} 
              onChange={(e) => setMonth(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>

            <select 
              className="form-select" 
              style={{ width: 'auto', minWidth: '85px', height: '34px', fontSize: '12.5px' }} 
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
              style={{ height: '34px' }} 
              onClick={handleExportCsv} 
              disabled={exportingCsv}
            >
              <LuDownload size={14} />
              <span>{exportingCsv ? 'Đang xuất...' : 'Xuất báo cáo Excel / CSV'}</span>
            </button>
          </div>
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

      {/* ==================== MODE 1: QUẢN LÝ KỲ LƯƠNG (4 BƯỚC NGHIỆP VỤ) ==================== */}
      {activeMode === 'period' && (
        <>
          {/* 4-Step Payroll Workflow Tabs */}
          {hasManageSalaryPermission && (
            <div className="saas-pill-tabs" style={{ marginBottom: '20px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => handleSelectStep('calculate')}
                className={`saas-pill-tab ${activeStep === 'calculate' ? 'active' : ''}`}
              >
                <LuPlay size={14} />
                <span>1. Tính toán bảng lương</span>
                <span style={{
                  fontSize: '11px', padding: '1px 8px', borderRadius: '10px',
                  background: activeStep === 'calculate' ? '#4f46e5' : 'var(--bg-glass-hover)',
                  color: activeStep === 'calculate' ? '#fff' : 'var(--text-secondary)', fontWeight: 700
                }}>
                  {salaries.length} NV
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectStep('adjustments')}
                className={`saas-pill-tab ${activeStep === 'adjustments' ? 'active' : ''}`}
              >
                <LuAward size={14} />
                <span>2. Điều chỉnh thưởng và khấu trừ</span>
                <span style={{
                  fontSize: '11px', padding: '1px 8px', borderRadius: '10px',
                  background: activeStep === 'adjustments' ? '#4f46e5' : 'var(--bg-glass-hover)',
                  color: activeStep === 'adjustments' ? '#fff' : 'var(--text-secondary)', fontWeight: 700
                }}>
                  {draftCount} mở sửa
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectStep('lock')}
                className={`saas-pill-tab ${activeStep === 'lock' ? 'active' : ''}`}
              >
                <LuLock size={14} />
                <span>3. Khóa sổ trình Admin duyệt</span>
                <span style={{
                  fontSize: '11px', padding: '1px 8px', borderRadius: '10px',
                  background: activeStep === 'lock' ? '#4f46e5' : 'var(--bg-glass-hover)',
                  color: activeStep === 'lock' ? '#fff' : 'var(--text-secondary)', fontWeight: 700
                }}>
                  {lockedCount} chờ duyệt
                </span>
              </button>
            </div>
          )}

          {/* Step Context & Primary Action Banner */}
          {hasManageSalaryPermission && (
            <div className="saas-card" style={{ padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderLeft: '4px solid #6366f1' }}>
              {activeStep === 'calculate' && (
                <>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                      Bước 1: Tính toán bảng lương tự động (Tháng {month}/{year})
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Hệ thống tổng hợp ngày công thực tế, nghỉ phép hưởng lương, giờ OT hợp lệ và tham số BHXH để tính lương cho toàn bộ nhân sự.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleCalculateAll}
                    disabled={calculating}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '36px', padding: '0 16px', fontWeight: 600 }}
                  >
                    <LuPlay size={14} />
                    <span>{calculating ? 'Đang tính lương...' : `Tính tất cả bảng lương T${month}/${year}`}</span>
                  </button>
                </>
              )}

              {activeStep === 'adjustments' && (
                <>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                      Bước 2: Điều chỉnh thưởng và kiểm tra khấu trừ
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Rà soát mức phạt đi trễ/về sớm, khấu trừ BHXH và nhấn nút <strong>"Thưởng"</strong> trên từng dòng nhân viên (trạng thái Draft) để cập nhật tiền thưởng bổ sung.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setStatusFilter(statusFilter === 'draft' ? 'ALL' : 'draft')}
                      style={{ height: '34px', fontSize: '12px' }}
                    >
                      {statusFilter === 'draft' ? 'Hiển thị tất cả' : `Chỉ hiện hồ sơ mở sửa (${draftCount})`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleSelectStep('lock')}
                      style={{ height: '34px', fontSize: '12px' }}
                    >
                      Tiếp tục: Khóa bảng lương →
                    </button>
                  </div>
                </>
              )}

              {activeStep === 'lock' && (
                <>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                      Bước 3: Khóa sổ bảng lương trình Admin phê duyệt
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Sau khi hoàn tất kiểm tra và điều chỉnh thưởng/khấu trừ, thực hiện khóa sổ để trình Super Admin phê duyệt & phát hành. Hiện có <strong>{draftCount}</strong> hồ sơ chờ khóa.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleLockAll}
                      disabled={lockingAll || draftCount === 0}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '36px', padding: '0 16px', fontWeight: 600 }}
                    >
                      <LuLock size={14} />
                      <span>{lockingAll ? 'Đang khóa sổ...' : `Khóa tất cả trình Admin duyệt (${draftCount})`}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 2. Unified SaaS Metric Grid */}
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Bản ghi lương T{month}/{year}</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuFileText size={16} />
                </div>
              </div>
              <div className="saas-metric-value">
                {salaries.length} <span className="saas-metric-unit">nhân sự</span>
              </div>
              <div className="saas-metric-sub">{draftCount} bản nháp đang mở</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Đã khóa sổ (Locked)</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(14, 165, 233, 0.1)', color: '#0ea5e9' }}>
                  <LuLock size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#0ea5e9' }}>
                {lockedCount} <span className="saas-metric-unit">hồ sơ</span>
              </div>
              <div className="saas-metric-sub">Đã chốt không thể sửa đổi</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Đã phát hành</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                  <LuSend size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#059669' }}>
                {publishedCount} <span className="saas-metric-unit">hồ sơ</span>
              </div>
              <div className="saas-metric-sub">Nhân viên đã nhận phiếu lương</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Tổng thực lãnh (Net Payroll)</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuDollarSign size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#d97706', fontSize: '18px' }}>
                {formatCurrency(totalNet)}
              </div>
              <div className="saas-metric-sub">Quỹ chi trả tài khoản thực tế</div>
            </div>
          </div>

          {/* 3. Main Dense Salary Table */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 className="saas-card-title">Chi Tiết Bảng Lương Nhân Sự Tháng {month}/{year}</h3>
                <p className="saas-card-subtitle">Tổng hợp ngày công, phụ cấp, OT, BHXH và thuế TNCN theo công thức tự động</p>
              </div>
              {isSuperAdmin && (draftCount + lockedCount > 0) && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handlePublishAll}
                    disabled={publishingAll}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      height: '34px',
                      padding: '0 16px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                      border: 'none',
                      boxShadow: '0 2px 10px rgba(16, 185, 129, 0.3)'
                    }}
                  >
                    <LuCheck size={15} />
                    <span>
                      {publishingAll
                        ? 'Đang duyệt toàn bộ...'
                        : `Duyệt toàn bộ bảng lương (${draftCount + lockedCount} hồ sơ)`}
                    </span>
                  </button>
                </div>
              )}
            </div>
            <DataTable 
              columns={columns}
              data={filteredSalaries}
              loading={loading}
              filters={salaryFilterToolbar}
              emptyTitle={`Chưa có dữ liệu bảng lương tháng ${month}/${year}`}
              emptyDescription="Nhấn 'Tính tất cả' ở Bước 1 để hệ thống tự động tổng hợp công và tính bảng lương."
            />
          </div>
        </>
      )}

      {/* ==================== MODE 2: KHIẾU NẠI BẢNG LƯƠNG ==================== */}
      {activeMode === 'complaints' && (
        <>
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Phiếu lương đã phát hành</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuFileText size={16} />
                </div>
              </div>
              <div className="saas-metric-value">{payslips.length} <span className="saas-metric-unit">phiếu</span></div>
              <div className="saas-metric-sub">Kỳ lương tháng {month}/{year}</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Khiếu nại chờ giải quyết</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                  <LuMessageSquare size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: complainedPayslips.length > 0 ? '#ef4444' : undefined }}>
                {complainedPayslips.length} <span className="saas-metric-unit">đơn</span>
              </div>
              <div className="saas-metric-sub">
                {complainedPayslips.length > 0 ? 'Cần kế toán kiểm tra & phản hồi' : 'Không có khiếu nại tồn đọng'}
              </div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Đã giải quyết hoàn tất</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                  <LuCheck size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#10b981' }}>
                {resolvedPayslips.length} <span className="saas-metric-unit">đơn</span>
              </div>
              <div className="saas-metric-sub">Đã gửi phản hồi cho nhân viên</div>
            </div>
          </div>

          <div className="saas-card" id="complaints-section" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
                  <LuMessageSquare style={{ color: complainedPayslips.length > 0 ? 'var(--status-danger-text)' : 'var(--brand-primary)' }} />
                  Danh Sách Khiếu Nại Phiếu Lương Tháng {month}/{year}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Hiển thị {allComplaintItems.length} hồ sơ khiếu nại và lịch sử phản hồi của phòng Kế toán
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', minWidth: '220px' }}>
                  <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Tìm tên nhân viên, nội dung..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
                  />
                </div>
                <select
                  className="form-select"
                  value={complaintFilter}
                  onChange={(e) => setComplaintFilter(e.target.value)}
                  style={{ width: 'auto', minWidth: '150px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
                >
                  <option value="ALL">Tất cả khiếu nại</option>
                  <option value="complained">Đang chờ xử lý ({complainedPayslips.length})</option>
                  <option value="resolved">Đã giải quyết ({resolvedPayslips.length})</option>
                </select>
              </div>
            </div>

            {allComplaintItems.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', background: 'var(--bg-elevated)' }}>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nhân viên</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Phòng ban</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nội dung khiếu nại</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Thời gian gửi</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Trạng thái</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Phản hồi / Giải quyết</th>
                      <th style={{ padding: '10px 12px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allComplaintItems.map((p) => (
                      <tr key={p._id} style={{ borderBottom: '1px solid var(--border-subtle)', background: p.status === 'complained' ? 'rgba(239, 68, 68, 0.03)' : 'transparent' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{p.department}</td>
                        <td style={{ padding: '10px 12px', maxWidth: '280px', color: p.status === 'complained' ? 'var(--status-danger-text)' : 'var(--text-secondary)', fontWeight: p.status === 'complained' ? 500 : 400 }}>
                          "{p.complaintNote}"
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {p.complaintAt ? new Date(p.complaintAt).toLocaleString('vi-VN') : '—'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {p.status === 'complained' ? (
                            <StatusBadge status="dispute" text="Đang khiếu nại" size="sm" />
                          ) : (
                            <StatusBadge status="resolved" text="Đã giải quyết" size="sm" />
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', maxWidth: '280px', color: p.resolutionNote ? 'var(--status-success-text)' : 'var(--text-muted)', fontStyle: p.resolutionNote ? 'normal' : 'italic', fontSize: '12px' }}>
                          {p.resolutionNote ? `"${p.resolutionNote}"` : 'Chưa có phản hồi'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <button 
                            type="button"
                            className={`btn ${p.status === 'complained' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ padding: '4px 10px', fontSize: '12px' }} 
                            onClick={() => handleOpenResolveModal(p)}
                          >
                            {p.status === 'complained' ? 'Xử lý / Trả lời' : 'Sửa phản hồi'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                Không có khiếu nại phiếu lương nào trong tháng {month}/{year}.
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== MODE 3: BÁO CÁO TIỀN LƯƠNG TOÀN CÔNG TY ==================== */}
      {activeMode === 'report' && (
        <>
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Tổng quỹ lương Gross</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuChartBar size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ fontSize: '18px' }}>{formatCurrency(totalGross)}</div>
              <div className="saas-metric-sub">{salaries.length} nhân sự trong kỳ T{month}/{year}</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Tổng Phụ cấp, OT & Thưởng</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                  <LuAward size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#10b981', fontSize: '18px' }}>
                +{formatCurrency(totalBonusAndOt)}
              </div>
              <div className="saas-metric-sub">Khoản cộng thu nhập trong tháng</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Tổng Khấu trừ BHXH & Phạt</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                  <LuShieldCheck size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#ef4444', fontSize: '18px' }}>
                -{formatCurrency(totalDeductions)}
              </div>
              <div className="saas-metric-sub">Bảo hiểm bắt buộc & phạt chuyên cần</div>
            </div>

            <div className="saas-metric-card">
              <div className="saas-metric-header">
                <span className="saas-metric-label">Tổng Thực Lãnh (Net Payroll)</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuDollarSign size={16} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#d97706', fontSize: '18px' }}>
                {formatCurrency(totalNet)}
              </div>
              <div className="saas-metric-sub">Thực chi chuyển khoản toàn công ty</div>
            </div>
          </div>

          {/* Bảng phân tích quỹ lương theo Phòng ban */}
          {deptReportSummary.length > 0 && (
            <div className="saas-card" style={{ padding: '20px', marginBottom: '20px' }}>
              <div className="saas-card-header" style={{ marginBottom: '14px' }}>
                <div>
                  <h3 className="saas-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <LuBuilding2 size={16} color="#6366f1" />
                    <span>Tổng Hợp Quỹ Lương Theo Phòng Ban — Tháng {month}/{year}</span>
                  </h3>
                  <p className="saas-card-subtitle">Phân tích cơ cấu chi phí lương, phụ cấp, tăng ca và thực chi theo từng đơn vị</p>
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Phòng ban</th>
                      <th>Số lượng nhân sự</th>
                      <th>Lương CB & Phụ cấp</th>
                      <th>Tăng ca OT & Thưởng</th>
                      <th>Khấu trừ BHXH & Phạt</th>
                      <th style={{ textAlign: 'right' }}>Tổng thực lãnh (Net)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deptReportSummary.map((d, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{d.department}</td>
                        <td>{d.headcount} nhân sự</td>
                        <td style={{ fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(d.baseAndAllowance)}</td>
                        <td style={{ color: 'var(--status-success-text)', fontVariantNumeric: 'tabular-nums' }}>+{formatCurrency(d.otAndBonus)}</td>
                        <td style={{ color: 'var(--status-danger-text)', fontVariantNumeric: 'tabular-nums' }}>-{formatCurrency(d.deductions)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--brand-primary)', fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrency(d.netTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bảng chi tiết báo cáo tiền lương toàn công ty */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Báo Cáo Chi Tiết Tiền Lương Nhân Viên Tháng {month}/{year}</h3>
                <p className="saas-card-subtitle">Dữ liệu báo cáo toàn công ty phục vụ kiểm toán, đối soát và xuất tệp Excel/CSV</p>
              </div>
            </div>
            <DataTable 
              columns={columns}
              data={filteredSalaries}
              loading={loading}
              filters={salaryFilterToolbar}
              emptyTitle={`Chưa có dữ liệu báo cáo lương tháng ${month}/${year}`}
              emptyDescription="Vui lòng thực hiện tính lương trong mục Quản lý kỳ lương trước khi trích xuất báo cáo."
            />
          </div>
        </>
      )}

      {/* 5. Modal: Edit Bonus & Deductions */}
      <Modal
        isOpen={Boolean(editModal)}
        onClose={() => setEditModal(null)}
        title="Chỉnh sửa thưởng & khấu trừ"
        subtitle={`Nhân viên: ${editModal?.userId?.name || ''}`}
        maxWidth="420px"
      >
        <div style={{ padding: '4px 0' }}>
          <div style={{ marginBottom: '14px' }}>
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

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Khấu trừ khác (VNĐ)
            </label>
            <input 
              className="form-input" 
              type="number" 
              min="0" 
              value={otherDeductionsInput} 
              onChange={(e) => setOtherDeductionsInput(e.target.value)} 
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditModal(null)} style={{ fontSize: '13px' }}>
              Hủy
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSaveBonus} style={{ fontSize: '13px' }}>
              Lưu điều chỉnh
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
