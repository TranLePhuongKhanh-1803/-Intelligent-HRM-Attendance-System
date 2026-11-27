import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  LuClock, 
  LuCalendar, 
  LuCheck, 
  LuX, 
  LuPlus, 
  LuSend, 
  LuSearch, 
  LuShieldAlert, 
  LuShieldCheck, 
  LuFileText,
  LuTimer,
  LuDownload,
  LuCamera,
  LuSparkles,
  LuLock,
  LuLockOpen
} from 'react-icons/lu';
import api from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const OvertimeManagement = ({ embedded = false, onStatsChange }) => {
  const { user } = useAuth();
  const [ots, setOts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');

  // Department OT Gate Config (Controlled by Department Manager)
  const [otConfig, setOtConfig] = useState({
    departmentName: '',
    otOpen: false,
    otSessionTitle: '',
    otAllowedDate: '',
    otDefaultStartTime: '17:30',
    otDefaultEndTime: '19:30',
  });
  const [savingOtConfig, setSavingOtConfig] = useState(false);
  const [otConfigMsg, setOtConfigMsg] = useState({ type: '', text: '' });

  // Form states for employee creation
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    date: '',
    requestedStartTime: '17:30',
    requestedEndTime: '19:30',
    reason: '',
  });

  // Slide-over Side Drawer states for Manager/Admin review
  const [showReviewDrawer, setShowReviewDrawer] = useState(false);
  const [selectedOt, setSelectedOt] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Dialog states
  const [confirmCancelDialog, setConfirmCancelDialog] = useState({ isOpen: false, otId: null });
  const [confirmReviewDialog, setConfirmReviewDialog] = useState({ isOpen: false, action: null });

  useEffect(() => {
    fetchOts();
    fetchOtGateConfig();
  }, [user]);

  const fetchOtGateConfig = async () => {
    if (!user || user.role === 'admin') return;
    try {
      const res = await api.get('/overtime/config');
      if (res.data) {
        setOtConfig({
          departmentName: res.data.departmentName || '',
          otOpen: Boolean(res.data.otOpen),
          otSessionTitle: res.data.otSessionTitle || '',
          otAllowedDate: res.data.otAllowedDate || '',
          otDefaultStartTime: res.data.otDefaultStartTime || '17:30',
          otDefaultEndTime: res.data.otDefaultEndTime || '19:30',
        });
      }
    } catch (err) {
      console.warn('Could not load department OT config:', err);
    }
  };

  const handleUpdateOtGate = async (nextOpenState) => {
    setSavingOtConfig(true);
    setOtConfigMsg({ type: '', text: '' });
    try {
      const payload = {
        ...otConfig,
        otOpen: nextOpenState !== undefined ? Boolean(nextOpenState) : otConfig.otOpen,
      };
      const res = await api.put('/overtime/config', payload);
      if (res.data?.config) {
        setOtConfig(res.data.config);
      }
      setOtConfigMsg({
        type: 'success',
        text: res.data?.message || 'Đã cập nhật trạng thái mở OT phòng ban!',
      });
    } catch (err) {
      setOtConfigMsg({
        type: 'error',
        text: err.response?.data?.message || 'Không thể cập nhật cấu hình mở OT.',
      });
    } finally {
      setSavingOtConfig(false);
    }
  };

  const handleOpenEmployeeRegisterModal = () => {
    if (!otConfig.otOpen) return;
    const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    setFormData({
      date: otConfig.otAllowedDate || todayStr,
      requestedStartTime: otConfig.otDefaultStartTime || '17:30',
      requestedEndTime: otConfig.otDefaultEndTime || '19:30',
      reason: otConfig.otSessionTitle || '',
    });
    setShowCreateModal(true);
  };

  const fetchOts = async () => {
    try {
      setLoading(true);
      setError('');
      let endpoint = '/overtime';
      if (user.role === 'employee') {
        endpoint = '/overtime/my';
      } else if (user.role === 'manager') {
        endpoint = '/overtime/department';
      }
      
      const res = await api.get(endpoint);
      const list = res.data || [];
      setOts(list);
      if (typeof onStatsChange === 'function') {
        onStatsChange({
          total: list.length,
          pending: list.filter(o => o.status === 'pending').length
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu làm thêm giờ');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateOt = async (e) => {
    e.preventDefault();
    setCreateSubmitting(true);
    try {
      await api.post('/overtime', formData);
      setFormData({ date: '', requestedStartTime: '17:30', requestedEndTime: '19:30', reason: '' });
      setShowCreateModal(false);
      await fetchOts();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi đăng ký làm thêm giờ');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const executeReviewOt = async (status) => {
    if (!selectedOt) return;
    setReviewSubmitting(true);
    try {
      await api.put(`/overtime/${selectedOt._id}/status`, {
        status,
        rejectionReason: reviewComment
      });
      setShowReviewDrawer(false);
      setSelectedOt(null);
      setReviewComment('');
      setConfirmReviewDialog({ isOpen: false, action: null });
      await fetchOts();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xử lý đơn OT');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!confirmCancelDialog.otId) return;
    try {
      await api.put(`/overtime/${confirmCancelDialog.otId}/cancel`);
      setConfirmCancelDialog({ isOpen: false, otId: null });
      await fetchOts();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi hủy đơn OT');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  const formatTimeObj = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  // Determine OT multiplier rate for display
  const getOtMultiplier = (dateStr) => {
    if (!dateStr) return { rate: '1.5x', numeric: 1.5, label: 'Ngày thường (150%)', tone: 'info' };
    const d = new Date(dateStr);
    const day = d.getDay();
    if (day === 0 || day === 6) {
      return { rate: '2.0x', numeric: 2.0, label: 'Cuối tuần (200%)', tone: 'warning' };
    }
    return { rate: '1.5x', numeric: 1.5, label: 'Ngày thường (150%)', tone: 'info' };
  };

  // Extract unique departments for filtering
  const availableDepartments = useMemo(() => {
    const depts = new Set();
    ots.forEach(item => {
      const d = item.department || (typeof item.user?.department === 'object' ? item.user?.department?.name : item.user?.department);
      if (d && !/^[0-9a-fA-F]{24}$/.test(String(d))) depts.add(d);
    });
    return Array.from(depts);
  }, [ots]);

  const filteredOts = useMemo(() => {
    return ots.filter((item) => {
      const rawDept = item.department || (typeof item.user?.department === 'object' ? item.user?.department?.name : item.user?.department) || '';
      const userDept = /^[0-9a-fA-F]{24}$/.test(String(rawDept)) ? (otConfig.departmentName || '') : rawDept;
      const matchSearch =
        !searchTerm ||
        (item.user?.name && item.user.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.reason && item.reason.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (userDept && userDept.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchDept = deptFilter === 'ALL' || userDept === deptFilter;
      return matchSearch && matchStatus && matchDept;
    });
  }, [ots, searchTerm, statusFilter, deptFilter, otConfig.departmentName]);

  // Statistics
  const stats = useMemo(() => {
    const total = ots.length;
    const pending = ots.filter(o => o.status === 'pending').length;
    const approved = ots.filter(o => o.status === 'approved').length;
    const totalValidMinutes = ots
      .filter(o => o.status === 'approved')
      .reduce((sum, o) => sum + (o.validOtMinutes || 0), 0);
    const totalValidHours = (totalValidMinutes / 60).toFixed(1);

    return { total, pending, approved, totalValidMinutes, totalValidHours };
  }, [ots]);

  // Export to CSV
  const handleExportCsv = () => {
    if (filteredOts.length === 0) {
      alert('Không có dữ liệu để xuất báo cáo');
      return;
    }
    const headers = ['Mã đơn', 'Nhân viên', 'Phòng ban', 'Ngày OT', 'Giờ bắt đầu', 'Giờ kết thúc', 'Giờ ra thực tế', 'Số phút hợp lệ', 'Lý do', 'Trạng thái'];
    const rows = filteredOts.map(o => [
      o._id || '',
      o.user?.name || 'Nhân sự',
      (typeof o.user?.department === 'object' ? o.user?.department?.name : otConfig.departmentName) || '—',
      formatDate(o.date),
      o.requestedStartTime || '',
      o.requestedEndTime || '',
      o.actualEndTime ? formatTimeObj(o.actualEndTime) : '—',
      o.validOtMinutes || 0,
      `"${(o.reason || '').replace(/"/g, '""')}"`,
      o.status === 'approved' ? 'Đã duyệt' : o.status === 'pending' ? 'Chờ duyệt' : o.status === 'rejected' ? 'Từ chối' : 'Đã hủy'
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Bao_cao_OT_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const currentMonthStr = `${new Date().getMonth() + 1}/${new Date().getFullYear()}`;

  if (loading && ots.length === 0) {
    return <LoadingState message="Đang tải dữ liệu làm thêm giờ..." minHeight="360px" />;
  }

  return (
    <div className={embedded ? '' : 'page-container'} style={{ padding: embedded ? '0' : '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      {!embedded && (
        <div className="saas-hero-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
            <div>
              <div className="saas-hero-badge">
                <LuClock size={12} />
                <span>Kiểm Soát Tăng Ca & Đối Soát Sinh Trắc Học</span>
              </div>
              <h1 className="saas-hero-title">
                {user.role === 'manager' 
                  ? `Quản lý & Mở đợt OT — ${otConfig.departmentName || user?.department?.name || 'Phòng ban'}` 
                  : 'Đăng ký & Theo dõi Làm thêm giờ (OT)'}
              </h1>
              <p className="saas-hero-subtitle">
                {user.role === 'employee'
                  ? 'Nhân viên đăng ký ca làm thêm khi Trưởng phòng ban mở cổng OT và thực hiện Check-out tại camera AI FaceID.'
                  : 'Trưởng phòng chủ động Mở / Đóng đợt đăng ký OT cho nhân viên và đối soát giờ thực tế kết chuyển sang bảng lương.'}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={handleExportCsv}
                className="btn btn-secondary"
              >
                <LuDownload size={14} />
                <span>Xuất báo cáo Excel</span>
              </button>

              {user.role === 'employee' && (
                <button 
                  onClick={handleOpenEmployeeRegisterModal}
                  disabled={!otConfig.otOpen}
                  title={otConfig.otOpen ? 'Đăng ký ca làm thêm giờ mới' : 'Chỉ được đăng ký khi Trưởng phòng ban mở đợt OT'}
                  className="btn btn-primary"
                  style={{
                    opacity: otConfig.otOpen ? 1 : 0.6,
                    cursor: otConfig.otOpen ? 'pointer' : 'not-allowed',
                    background: otConfig.otOpen ? undefined : '#64748b',
                    borderColor: otConfig.otOpen ? undefined : '#64748b',
                  }}
                >
                  {otConfig.otOpen ? <LuPlus size={15} /> : <LuLock size={14} />}
                  <span>{otConfig.otOpen ? 'Đăng ký OT mới' : 'Chờ Trưởng phòng mở OT'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 1B. MANAGER CONTROL PANEL: Mở / Đóng cổng đăng ký OT cho Phòng ban */}
      {user.role === 'manager' && (
        <div
          style={{
            background: 'var(--bg-card)',
            border: otConfig.otOpen ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border-color)',
            borderLeft: otConfig.otOpen ? '4px solid #10b981' : '4px solid #f59e0b',
            borderRadius: '12px',
            padding: '16px 20px',
            marginBottom: '16px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: otConfig.otOpen ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                  color: otConfig.otOpen ? '#059669' : '#d97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {otConfig.otOpen ? <LuLockOpen size={17} /> : <LuLock size={17} />}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
                    Cổng Đăng ký OT — Phòng {otConfig.departmentName || user?.department?.name || 'Chuyên môn'}
                  </strong>
                  <span
                    style={{
                      padding: '2px 10px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      background: otConfig.otOpen ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                      color: otConfig.otOpen ? '#059669' : '#d97706',
                    }}
                  >
                    {otConfig.otOpen ? '● Đang mở' : '● Đang đóng'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {otConfig.otOpen ? (
                <>
                  <button
                    type="button"
                    disabled={savingOtConfig}
                    onClick={() => handleUpdateOtGate(true)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: '1px solid rgba(37, 99, 235, 0.3)',
                      background: 'rgba(37, 99, 235, 0.08)',
                      color: '#2563eb',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Lưu cập nhật đợt OT
                  </button>
                  <button
                    type="button"
                    disabled={savingOtConfig}
                    onClick={() => handleUpdateOtGate(false)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#dc2626',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <LuLock size={13} />
                    <span>Đóng cổng OT</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={savingOtConfig}
                  onClick={() => handleUpdateOtGate(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#10b981',
                    color: '#ffffff',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)',
                  }}
                >
                  <LuLockOpen size={14} />
                  <span>{savingOtConfig ? 'Đang mở...' : 'Mở đợt đăng ký OT cho phòng ban'}</span>
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Nội dung / Tên đợt tăng ca
              </label>
              <input
                type="text"
                placeholder="VD: Tăng ca triển khai dự án Sprint cuối tháng..."
                value={otConfig.otSessionTitle}
                onChange={(e) => setOtConfig(prev => ({ ...prev, otSessionTitle: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Ngày mở OT (Trống = Mọi ngày)
              </label>
              <input
                type="date"
                value={otConfig.otAllowedDate}
                onChange={(e) => setOtConfig(prev => ({ ...prev, otAllowedDate: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Giờ bắt đầu mặc định
              </label>
              <input
                type="time"
                value={otConfig.otDefaultStartTime}
                onChange={(e) => setOtConfig(prev => ({ ...prev, otDefaultStartTime: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Giờ kết thúc mặc định
              </label>
              <input
                type="time"
                value={otConfig.otDefaultEndTime}
                onChange={(e) => setOtConfig(prev => ({ ...prev, otDefaultEndTime: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {otConfigMsg.text && (
            <div
              style={{
                marginTop: '10px',
                padding: '7px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                background: otConfigMsg.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                color: otConfigMsg.type === 'error' ? '#dc2626' : '#059669',
              }}
            >
              {otConfigMsg.text}
            </div>
          )}
        </div>
      )}

      {/* 1C. EMPLOYEE STATUS BANNER: Thông báo trạng thái Mở / Đóng OT của Trưởng phòng */}
      {user.role === 'employee' && (
        <div
          style={{
            background: otConfig.otOpen ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.08)',
            border: otConfig.otOpen ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: otConfig.otOpen ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                color: otConfig.otOpen ? '#059669' : '#d97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {otConfig.otOpen ? <LuLockOpen size={16} /> : <LuLock size={16} />}
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: otConfig.otOpen ? '#059669' : '#d97706' }}>
                {otConfig.otOpen
                  ? `Đợt OT đang mở${otConfig.otSessionTitle ? `: ${otConfig.otSessionTitle}` : ''}`
                  : 'Cổng đăng ký OT hiện đang đóng'}
              </div>
              {otConfig.otOpen && (
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {`Khung giờ: ${otConfig.otDefaultStartTime} – ${otConfig.otDefaultEndTime}${otConfig.otAllowedDate ? ` • Ngày: ${formatDate(otConfig.otAllowedDate)}` : ''}`}
                </div>
              )}
            </div>
          </div>

          {otConfig.otOpen && (
            <button
              type="button"
              onClick={handleOpenEmployeeRegisterModal}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                background: '#059669',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <LuPlus size={14} />
              <span>Đăng ký tham gia OT ngay</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '6px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', color: 'var(--status-danger-text)', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', marginBottom: '16px' }}>
          <LuShieldAlert size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Unified SaaS Metric Grid */}
      <div className="saas-metric-grid">
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng đơn đăng ký</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <LuFileText size={16} />
            </div>
          </div>
          <div className="saas-metric-value">
            {stats.total} <span className="saas-metric-unit">đơn</span>
          </div>
          <div className="saas-metric-sub">Tháng hiện tại ({currentMonthStr})</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đơn chờ phê duyệt</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <LuClock size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: stats.pending > 0 ? '#d97706' : undefined }}>
            {stats.pending} <span className="saas-metric-unit">đơn</span>
          </div>
          <div className="saas-metric-sub">{stats.pending > 0 ? 'Cần xét duyệt kịp thời' : 'Đã xét duyệt hết'}</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đã chấp thuận</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuCheck size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>
            {stats.approved} <span className="saas-metric-unit">đơn</span>
          </div>
          <div className="saas-metric-sub">Sẵn sàng kết chuyển lương</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng giờ OT hợp lệ</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <LuSparkles size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#2563eb' }}>
            {stats.totalValidHours} <span className="saas-metric-unit">giờ</span>
          </div>
          <div className="saas-metric-sub">Đã đối soát FaceID thực tế</div>
        </div>
      </div>

      {/* 3. Main Data Table Surface */}
      <div className="saas-card" style={{ padding: '0', overflow: 'hidden', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
        {/* Seamless Attached Toolbar */}
        <div 
          style={{ 
            padding: '12px 16px', 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            flexWrap: 'wrap', 
            gap: '12px',
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-color)'
          }}
        >
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', flex: 1, minWidth: '280px' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', minWidth: '240px', flex: 1 }}>
              <LuSearch size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text" 
                placeholder="Tìm kiếm theo nhân viên, phòng ban, lý do..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ 
                  padding: '7px 12px 7px 34px', 
                  width: '100%', 
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '0.8125rem',
                  outline: 'none'
                }}
              />
            </div>

            {/* Status Filter */}
            <select 
              value={statusFilter} 
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ 
                padding: '7px 10px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontSize: '0.8125rem',
                outline: 'none',
                minWidth: '150px'
              }}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="pending">Đang chờ duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="rejected">Từ chối</option>
              <option value="cancelled">Đã hủy</option>
            </select>

            {/* Department Filter */}
            {availableDepartments.length > 0 && user.role !== 'employee' && (
              <select 
                value={deptFilter} 
                onChange={(e) => setDeptFilter(e.target.value)}
                style={{ 
                  padding: '7px 10px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '0.8125rem',
                  outline: 'none',
                  minWidth: '150px'
                }}
              >
                <option value="ALL">Tất cả phòng ban</option>
                {availableDepartments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Hiển thị <strong style={{ color: 'var(--text-primary)' }}>{filteredOts.length}</strong> trên {ots.length} bản ghi
            </div>
            {embedded && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn btn-secondary"
                style={{ height: '32px', padding: '0 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <LuDownload size={13} />
                <span>Xuất báo cáo Excel</span>
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                {user.role !== 'employee' && (
                  <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    NHÂN VIÊN
                  </th>
                )}
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  NGÀY & HỆ SỐ
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  KHUNG GIỜ ĐĂNG KÝ
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  CHECK-OUT THỰC TẾ
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  GIỜ HỢP LỆ
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  LÝ DO CÔNG VIỆC
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  TRẠNG THÁI
                </th>
                <th style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>
                  THAO TÁC
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredOts.length === 0 ? (
                <tr>
                  <td colSpan={user.role !== 'employee' ? 8 : 7} style={{ padding: '36px 16px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        <LuFileText size={18} />
                      </div>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Chưa có yêu cầu làm thêm giờ nào
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '380px' }}>
                        Các yêu cầu OT mới được đăng ký sẽ xuất hiện tại đây để đối soát và phê duyệt.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOts.map((row) => {
                  const rawDept = row.department || (typeof row.user?.department === 'object' ? row.user?.department?.name : row.user?.department) || '';
                  const deptName = /^[0-9a-fA-F]{24}$/.test(String(rawDept)) ? (otConfig.departmentName || 'Phòng chuyên môn') : (rawDept || '—');
                  const rateInfo = getOtMultiplier(row.date);

                  return (
                    <tr 
                      key={row._id} 
                      style={{ 
                        height: '46px', 
                        borderBottom: '1px solid var(--border-color)',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      {/* Employee Column */}
                      {user.role !== 'employee' && (
                        <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                background: 'rgba(37, 99, 235, 0.12)',
                                color: '#2563eb',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                flexShrink: 0
                              }}
                            >
                              {row.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                            </div>
                            <div>
                              <strong style={{ color: 'var(--text-primary)', fontSize: '0.8125rem', display: 'block', lineHeight: 1.2 }}>
                                {row.user?.name || 'Nhân sự'}
                              </strong>
                              <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                                {deptName}
                              </span>
                            </div>
                          </div>
                        </td>
                      )}

                      {/* Date & Rate */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.8125rem' }}>
                            {formatDate(row.date)}
                          </span>
                          <span 
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: rateInfo.rate === '2.0x' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(37, 99, 235, 0.1)',
                              color: rateInfo.rate === '2.0x' ? '#d97706' : '#2563eb',
                              border: `1px solid ${rateInfo.rate === '2.0x' ? 'rgba(245, 158, 11, 0.25)' : 'rgba(37, 99, 235, 0.25)'}`
                            }}
                          >
                            {rateInfo.rate}
                          </span>
                        </div>
                      </td>

                      {/* Requested Time */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)', fontSize: '0.8125rem', fontWeight: 600 }}>
                          {row.requestedStartTime} – {row.requestedEndTime}
                        </span>
                      </td>

                      {/* Actual Check-out Log */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        {row.actualEndTime ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#059669', fontWeight: 600, fontSize: '0.8125rem' }}>
                            <LuCamera size={13} style={{ color: '#10b981' }} />
                            <span>Ra lúc: {formatTimeObj(row.actualEndTime)}</span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Chưa có log</span>
                        )}
                      </td>

                      {/* Valid Hours */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: (row.validOtMinutes || 0) > 0 ? '#059669' : 'var(--text-muted)' }}>
                          {row.validOtMinutes || 0} phút
                        </span>
                        {(row.validOtMinutes || 0) > 0 && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginLeft: '4px' }}>
                            (~{((row.validOtMinutes || 0) / 60).toFixed(1)}h)
                          </span>
                        )}
                      </td>

                      {/* Work Reason */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        <span 
                          style={{ 
                            color: 'var(--text-secondary)', 
                            fontSize: '0.78rem', 
                            display: 'block', 
                            maxWidth: '220px', 
                            overflow: 'hidden', 
                            textOverflow: 'ellipsis', 
                            whiteSpace: 'nowrap' 
                          }} 
                          title={row.reason}
                        >
                          {row.reason || '—'}
                        </span>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle' }}>
                        <StatusBadge status={row.status} />
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '8px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                          {user.role !== 'employee' && row.status === 'pending' && (
                            <button
                              onClick={() => {
                                setSelectedOt(row);
                                setReviewComment('');
                                setShowReviewDrawer(true);
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '5px 10px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: '#2563eb',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              <LuCheck size={12} />
                              <span>Xét duyệt</span>
                            </button>
                          )}

                          {user.role === 'employee' && row.status === 'pending' && (
                            <button
                              onClick={() => setConfirmCancelDialog({ isOpen: true, otId: row._id })}
                              style={{
                                padding: '4px 10px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: '#dc2626',
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                borderRadius: '6px',
                                cursor: 'pointer'
                              }}
                            >
                              Hủy đơn
                            </button>
                          )}

                          {row.status !== 'pending' && user.role !== 'employee' && (
                            <button
                              onClick={() => {
                                setSelectedOt(row);
                                setShowReviewDrawer(true);
                              }}
                              style={{
                                padding: '4px 10px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '6px',
                                cursor: 'pointer'
                              }}
                            >
                              Chi tiết
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Modal: Employee Register OT */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !createSubmitting && setShowCreateModal(false)}
        title="Đăng Ký Làm Thêm Giờ (Overtime)"
        maxWidth="520px"
      >
        <form onSubmit={handleCreateOt} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {otConfig.otSessionTitle && (
            <div style={{ padding: '10px 12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', fontSize: '12.5px', color: '#059669' }}>
              <strong>Đợt OT đang mở của phòng ban:</strong> {otConfig.otSessionTitle}
            </div>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Ngày làm việc <span style={{ color: '#ef4444' }}>*</span>
              </label>
              {otConfig.otAllowedDate && (
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <LuLock size={11} /> Cố định theo đợt mở của Trưởng phòng
                </span>
              )}
            </div>
            <input 
              type="date" 
              required 
              value={otConfig.otAllowedDate || formData.date}
              readOnly={Boolean(otConfig.otAllowedDate)}
              disabled={Boolean(otConfig.otAllowedDate)}
              onChange={(e) => !otConfig.otAllowedDate && setFormData({ ...formData, date: e.target.value })} 
              style={{
                width: '100%',
                padding: '8px 12px',
                background: otConfig.otAllowedDate ? 'rgba(16, 185, 129, 0.06)' : 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontSize: '0.8125rem',
                fontWeight: otConfig.otAllowedDate ? 600 : 400,
                cursor: otConfig.otAllowedDate ? 'not-allowed' : 'text',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Giờ bắt đầu OT <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input 
                type="time" 
                required 
                value={formData.requestedStartTime} 
                onChange={(e) => setFormData({ ...formData, requestedStartTime: e.target.value })} 
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '0.8125rem',
                  outline: 'none'
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Giờ kết thúc OT <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input 
                type="time" 
                required 
                value={formData.requestedEndTime} 
                onChange={(e) => setFormData({ ...formData, requestedEndTime: e.target.value })} 
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '0.8125rem',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Nội dung công việc làm thêm <span style={{ color: '#ef4444' }}>*</span>
              </label>
              {otConfig.otSessionTitle && (
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <LuLock size={11} /> Cố định theo Trưởng phòng (Không thể xóa)
                </span>
              )}
            </div>
            <textarea 
              rows={3}
              required 
              readOnly={Boolean(otConfig.otSessionTitle)}
              placeholder="Ghi rõ đầu việc cần hoàn thành trong ca OT..." 
              value={otConfig.otSessionTitle ? otConfig.otSessionTitle : formData.reason} 
              onChange={(e) => {
                if (!otConfig.otSessionTitle) {
                  setFormData({ ...formData, reason: e.target.value });
                }
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                background: otConfig.otSessionTitle ? 'rgba(16, 185, 129, 0.06)' : 'var(--bg-secondary)',
                border: otConfig.otSessionTitle ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontWeight: otConfig.otSessionTitle ? 600 : 400,
                fontSize: '0.8125rem',
                cursor: otConfig.otSessionTitle ? 'not-allowed' : 'text',
                outline: 'none',
                resize: otConfig.otSessionTitle ? 'none' : 'vertical'
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button 
              type="button" 
              onClick={() => setShowCreateModal(false)}
              disabled={createSubmitting}
              style={{
                padding: '7px 14px',
                fontSize: '0.8125rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              disabled={createSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 16px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              <LuSend size={14} />
              <span>{createSubmitting ? 'Đang gửi...' : 'Gửi đăng ký OT'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Slide-Over Side Drawer (440px): Review & Audit */}
      {showReviewDrawer && selectedOt && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'flex-end',
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(2px)'
          }}
          onClick={() => !reviewSubmitting && setShowReviewDrawer(false)}
        >
          <div 
            style={{
              width: '100%',
              maxWidth: '440px',
              height: '100%',
              background: 'var(--bg-card)',
              borderLeft: '1px solid var(--border-color)',
              boxShadow: '-12px 0 30px rgba(15, 23, 42, 0.2)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div style={{ padding: '16px 20px', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Thẩm Định Đăng Ký OT
                </h3>
                <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  Mã đơn: #OT-{selectedOt._id?.slice(-6)?.toUpperCase()}
                </span>
              </div>
              <button 
                onClick={() => setShowReviewDrawer(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px', borderRadius: '4px' }}
              >
                <LuX size={18} />
              </button>
            </div>

            {/* Drawer Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Employee Summary Card */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(37, 99, 235, 0.12)', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.875rem' }}>
                  {selectedOt.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {selectedOt.user?.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {otConfig.departmentName || (typeof selectedOt.user?.department === 'object' ? selectedOt.user?.department?.name : 'Phòng chuyên môn')} • Ngày làm: {formatDate(selectedOt.date)}
                  </div>
                </div>
              </div>

              {/* Comparison Plan vs Actual */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '10px 12px' }}>
                  <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, display: 'block', marginBottom: '2px' }}>
                    ĐĂNG KÝ (KẾ HOẠCH)
                  </span>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#2563eb', fontFamily: 'monospace' }}>
                    {selectedOt.requestedStartTime} – {selectedOt.requestedEndTime}
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: 'var(--text-secondary)' }}>
                    Hệ số: {getOtMultiplier(selectedOt.date).rate}
                  </span>
                </div>

                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '10px 12px' }}>
                  <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, display: 'block', marginBottom: '2px' }}>
                    THỰC TẾ (FACE ID LOG)
                  </span>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: selectedOt.actualEndTime ? '#059669' : 'var(--text-muted)', fontFamily: 'monospace' }}>
                    {selectedOt.actualEndTime ? `Ra: ${formatTimeObj(selectedOt.actualEndTime)}` : 'Chưa ghi nhận'}
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: selectedOt.validOtMinutes > 0 ? '#059669' : 'var(--text-muted)' }}>
                    {selectedOt.validOtMinutes || 0} phút hợp lệ
                  </span>
                </div>
              </div>

              {/* Overtime Conversion Breakdown */}
              <div style={{ background: 'rgba(37, 99, 235, 0.08)', border: '1px solid rgba(37, 99, 235, 0.2)', borderRadius: '6px', padding: '10px 12px' }}>
                <div style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700, marginBottom: '2px' }}>
                  💡 Công thức kết chuyển tính lương:
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-primary)' }}>
                  {((selectedOt.validOtMinutes || 0) / 60).toFixed(1)} giờ thực tế × {getOtMultiplier(selectedOt.date).numeric} ({getOtMultiplier(selectedOt.date).label}) = <strong style={{ color: '#2563eb' }}>{(((selectedOt.validOtMinutes || 0) / 60) * getOtMultiplier(selectedOt.date).numeric).toFixed(1)} giờ quy đổi</strong>
                </div>
              </div>

              {/* Reason */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '10px 12px' }}>
                <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Nội dung công việc làm thêm
                </span>
                <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                  {selectedOt.reason || '—'}
                </p>
              </div>

              {/* Manager Note Textarea */}
              {selectedOt.status === 'pending' && (
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                    Ý kiến thẩm định / Ghi chú phản hồi
                  </label>
                  <textarea 
                    rows={3}
                    placeholder="Ghi rõ lý do phê duyệt hoặc từ chối đơn làm thêm giờ..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '0.8125rem',
                      outline: 'none',
                      resize: 'vertical'
                    }}
                  />
                </div>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div style={{ padding: '14px 20px', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button 
                type="button" 
                onClick={() => setShowReviewDrawer(false)}
                disabled={reviewSubmitting}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.8125rem',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Đóng
              </button>

              {selectedOt.status === 'pending' && (
                <>
                  <button 
                    type="button" 
                    onClick={() => setConfirmReviewDialog({ isOpen: true, action: 'rejected' })}
                    disabled={reviewSubmitting}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 12px',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#dc2626',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      borderRadius: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <LuX size={14} />
                    <span>Từ chối</span>
                  </button>

                  <button 
                    type="button" 
                    onClick={() => setConfirmReviewDialog({ isOpen: true, action: 'approved' })}
                    disabled={reviewSubmitting}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 14px',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      background: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <LuCheck size={14} />
                    <span>Chấp thuận OT</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Employee Cancel */}
      <ConfirmationDialog
        isOpen={confirmCancelDialog.isOpen}
        onClose={() => setConfirmCancelDialog({ isOpen: false, otId: null })}
        onConfirm={handleConfirmCancel}
        title="Xác nhận hủy đăng ký làm thêm giờ"
        message="Bạn có chắc chắn muốn hủy đăng ký làm thêm giờ này không?"
        confirmText="Xác nhận hủy"
        confirmTone="danger"
      />

      {/* Confirmation Dialog for Review Action */}
      <ConfirmationDialog
        isOpen={confirmReviewDialog.isOpen}
        onClose={() => setConfirmReviewDialog({ isOpen: false, action: null })}
        onConfirm={() => executeReviewOt(confirmReviewDialog.action)}
        title={confirmReviewDialog.action === 'approved' ? 'Xác nhận chấp thuận đơn OT' : 'Xác nhận từ chối đơn OT'}
        message={
          confirmReviewDialog.action === 'approved'
            ? 'Bạn có chắc chắn muốn phê duyệt ca làm thêm giờ này? Thời gian OT hợp lệ sẽ được tổng hợp khi tính lương.'
            : 'Bạn có chắc chắn muốn từ chối ca làm thêm giờ này?'
        }
        confirmText={confirmReviewDialog.action === 'approved' ? 'Duyệt đơn' : 'Từ chối đơn'}
        confirmTone={confirmReviewDialog.action === 'approved' ? 'primary' : 'danger'}
        isLoading={reviewSubmitting}
      />
    </div>
  );
};

export default OvertimeManagement;
