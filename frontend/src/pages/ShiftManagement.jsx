import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  LuClock, 
  LuPlus, 
  LuPencil, 
  LuTrash2, 
  LuTimer, 
  LuSun, 
  LuMoon, 
  LuShieldCheck, 
  LuLayers,
  LuCalendar,
  LuCalendarCheck,
  LuInfo,
  LuSparkles
} from 'react-icons/lu';
import api from '../services/api';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const ShiftManagement = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'shifts' ? 'shifts' : 'schedule';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync tab change with URL search param
  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  /* =========================================================================
     1. WORK SCHEDULE STATE (Cấu hình lịch làm việc cố định T2 - Sáng T7)
     ========================================================================= */
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingDay, setEditingDay] = useState(null);
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState({ type: '', text: '' });
  const [scheduleFormData, setScheduleFormData] = useState({
    startTime: '08:00',
    endTime: '17:00',
    breakStartTime: '12:00',
    breakEndTime: '13:00',
    isWorkingDay: true,
    isHalfDay: false,
    standardHours: 8,
    workdayValue: 1.0,
    gracePeriodMinutes: 5
  });

  const fetchSchedules = async () => {
    setLoadingSchedules(true);
    try {
      const res = await api.get('/work-schedules');
      setSchedules(res.data || []);
    } catch (err) {
      console.error('Error fetching work schedules:', err);
      setScheduleMessage({ type: 'danger', text: 'Không thể tải cấu hình lịch làm việc.' });
    } finally {
      setLoadingSchedules(false);
    }
  };

  const handleEditSchedule = (schedule) => {
    setEditingDay(schedule);
    setScheduleFormData({
      startTime: schedule.startTime || '08:00',
      endTime: schedule.endTime || '17:00',
      breakStartTime: schedule.breakStartTime || '',
      breakEndTime: schedule.breakEndTime || '',
      isWorkingDay: schedule.isWorkingDay,
      isHalfDay: schedule.isHalfDay,
      standardHours: schedule.standardHours || 8,
      workdayValue: schedule.workdayValue || 1.0,
      gracePeriodMinutes: schedule.gracePeriodMinutes || 5
    });
    setShowScheduleModal(true);
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setSubmittingSchedule(true);
    try {
      await api.put(`/work-schedules/${editingDay._id || editingDay.dayOfWeek}`, scheduleFormData);
      setScheduleMessage({ type: 'success', text: `Đã cập nhật cấu hình làm việc cho ${editingDay.dayName}.` });
      setShowScheduleModal(false);
      await fetchSchedules();
    } catch (err) {
      setScheduleMessage({ type: 'danger', text: err.response?.data?.message || 'Có lỗi xảy ra khi lưu lịch.' });
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const workingDaysCount = schedules.filter(s => s.isWorkingDay).length;
  const totalStandardHoursWeekly = schedules.reduce((sum, s) => sum + (s.isWorkingDay ? (s.standardHours || 0) : 0), 0);

  const scheduleColumns = [
    {
      header: 'Thứ trong tuần',
      key: 'dayName',
      render: (row) => (
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.dayName}</strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            {row.dayOfWeek === 0 ? 'Chủ nhật / Cuối tuần' : (row.dayOfWeek === 6 ? 'Thứ 7 / Nửa ngày' : 'Ngày làm việc tiêu chuẩn')}
          </div>
        </div>
      )
    },
    {
      header: 'Tính chất ngày',
      key: 'type',
      render: (row) => {
        const isOff = row.isOff || !row.isWorkingDay;
        const isHalf = row.isHalfDay;
        return (
          <span 
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: isOff ? 'var(--status-danger-bg)' : isHalf ? 'var(--status-warning-bg)' : 'var(--status-success-bg)',
              color: isOff ? 'var(--status-danger-text)' : isHalf ? 'var(--status-warning-text)' : 'var(--status-success-text)',
              border: `1px solid ${isOff ? 'var(--status-danger-border)' : isHalf ? 'var(--status-warning-border)' : 'var(--status-success-border)'}`
            }}
          >
            {isOff ? 'Nghỉ cố định (OFF)' : isHalf ? 'Làm việc nửa ngày (0.5 công)' : 'Làm việc trọn ngày (1.0 công)'}
          </span>
        );
      }
    },
    {
      header: 'Khung giờ tiêu chuẩn',
      key: 'hours',
      render: (row) => (
        <div style={{ fontSize: '13px' }}>
          {row.isWorkingDay ? (
            <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
              {row.startTime} ➔ {row.endTime}
            </strong>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>—</span>
          )}
        </div>
      )
    },
    {
      header: 'Nghỉ giữa ca',
      key: 'break',
      render: (row) => (
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          {row.breakStartTime && row.breakEndTime ? `${row.breakStartTime} – ${row.breakEndTime}` : '—'}
        </span>
      )
    },
    {
      header: 'Giờ chuẩn',
      key: 'standardHours',
      render: (row) => <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{row.standardHours || 0}h</strong>
    },
    {
      header: 'Công chuẩn',
      key: 'workdayValue',
      render: (row) => (
        <span style={{ color: 'var(--brand-primary)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {row.workdayValue} công
        </span>
      )
    },
    {
      header: 'Dung sai (Grace)',
      key: 'gracePeriodMinutes',
      render: (row) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{row.isWorkingDay ? `${row.gracePeriodMinutes || 0} phút` : '—'}</span>
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '3px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          onClick={() => handleEditSchedule(row)}
          title="Chỉnh sửa lịch ngày này"
        >
          <LuPencil size={12} />
          <span>Sửa</span>
        </button>
      )
    }
  ];

  /* =========================================================================
     2. SHIFTS STATE (Danh mục ca làm việc - Shifts)
     ========================================================================= */
  const [shifts, setShifts] = useState([]);
  const [loadingShifts, setLoadingShifts] = useState(true);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [submittingShift, setSubmittingShift] = useState(false);
  const [shiftError, setShiftError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, shift: null });

  const [shiftFormData, setShiftFormData] = useState({
    name: '',
    code: '',
    startTime: '',
    endTime: '',
    breakStartTime: '',
    breakEndTime: '',
    workingHours: 8,
    gracePeriodMinutes: 5,
    isActive: true,
    description: ''
  });

  const fetchShifts = async () => {
    try {
      setLoadingShifts(true);
      const res = await api.get('/shifts');
      setShifts(res.data || []);
    } catch (err) {
      console.error('Error fetching shifts:', err);
    } finally {
      setLoadingShifts(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
    fetchShifts();
  }, []);

  const handleCreateShift = () => {
    setEditingShift(null);
    setShiftError('');
    setShiftFormData({
      name: '',
      code: '',
      startTime: '08:00',
      endTime: '17:00',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      workingHours: 8,
      gracePeriodMinutes: 5,
      isActive: true,
      description: ''
    });
    setShowShiftModal(true);
  };

  const handleEditShift = (shift) => {
    setEditingShift(shift);
    setShiftError('');
    setShiftFormData({
      name: shift.name,
      code: shift.code,
      startTime: shift.startTime,
      endTime: shift.endTime,
      breakStartTime: shift.breakStartTime || '',
      breakEndTime: shift.breakEndTime || '',
      workingHours: shift.workingHours || 8,
      gracePeriodMinutes: shift.gracePeriodMinutes || 5,
      isActive: shift.isActive !== undefined ? shift.isActive : true,
      description: shift.description || ''
    });
    setShowShiftModal(true);
  };

  const handleSubmitShift = async (e) => {
    e.preventDefault();
    setShiftError('');
    setSubmittingShift(true);
    try {
      if (editingShift) {
        await api.put(`/shifts/${editingShift._id}`, shiftFormData);
      } else {
        await api.post('/shifts', shiftFormData);
      }
      setShowShiftModal(false);
      await fetchShifts();
    } catch (err) {
      setShiftError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu ca làm việc');
    } finally {
      setSubmittingShift(false);
    }
  };

  const executeDeleteShift = async () => {
    if (!deleteConfirm.shift) return;
    try {
      await api.delete(`/shifts/${deleteConfirm.shift._id}`);
      setDeleteConfirm({ isOpen: false, shift: null });
      await fetchShifts();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi xóa ca làm việc');
    }
  };

  const activeShiftCount = shifts.filter(s => s.isActive).length;

  const shiftColumns = [
    {
      header: 'Tên Ca & Mã Ca',
      key: 'name',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.name}</strong>
          <span style={{ fontSize: '11px', color: 'var(--brand-primary)', fontWeight: 600 }}>
            Mã: {row.code}
          </span>
        </div>
      )
    },
    {
      header: 'Khung giờ làm việc',
      key: 'time',
      render: (row) => (
        <div style={{ fontSize: '13px' }}>
          <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
            {row.startTime} ➔ {row.endTime}
          </strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Nghỉ giữa ca: {row.breakStartTime ? `${row.breakStartTime} – ${row.breakEndTime}` : 'Không nghỉ'}
          </div>
        </div>
      )
    },
    {
      header: 'Số giờ công',
      key: 'workingHours',
      render: (row) => (
        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          {row.workingHours} giờ
        </span>
      )
    },
    {
      header: 'Dung sai trễ (Grace)',
      key: 'gracePeriodMinutes',
      render: (row) => (
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          {row.gracePeriodMinutes || 0} phút
        </span>
      )
    },
    {
      header: 'Tính chất ca',
      key: 'overnight',
      render: (row) => {
        const isOvernight = row.isOvernight || (row.startTime && row.endTime && row.startTime > row.endTime);
        return (
          <span 
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: isOvernight ? 'rgba(139, 92, 246, 0.12)' : 'rgba(59, 130, 246, 0.12)',
              color: isOvernight ? '#8b5cf6' : 'var(--brand-primary)',
              border: `1px solid ${isOvernight ? 'rgba(139, 92, 246, 0.25)' : 'rgba(59, 130, 246, 0.25)'}`
            }}
          >
            {isOvernight ? <LuMoon size={12} /> : <LuSun size={12} />}
            {isOvernight ? 'Ca đêm / Qua ngày' : 'Ca ngày'}
          </span>
        );
      }
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (row) => (
        <StatusBadge 
          status={row.isActive ? 'active' : 'locked'} 
          text={row.isActive ? 'Đang hoạt động' : 'Tạm ngưng'} 
          size="sm"
        />
      )
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '3px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            onClick={() => handleEditShift(row)}
            title="Sửa ca làm việc"
          >
            <LuPencil size={12} />
            <span>Sửa</span>
          </button>
          <button
            type="button"
            className="btn btn-danger"
            style={{ padding: '3px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center' }}
            onClick={() => setDeleteConfirm({ isOpen: true, shift: row })}
            title="Xóa ca làm việc"
          >
            <LuTrash2 size={12} />
          </button>
        </div>
      )
    }
  ];

  const shiftActionButtons = (
    <button 
      type="button"
      className="btn btn-primary"
      onClick={handleCreateShift}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuPlus size={14} />
      <span>Thêm ca mới</span>
    </button>
  );

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div className="saas-hero-badge">
              <LuCalendarCheck size={13} />
              <span>Cấu Hình Ca & Định Mức Lịch Làm Việc Doanh Nghiệp</span>
            </div>
            <h1 className="saas-hero-title">
              Quản Lý Ca & Lịch Làm Việc Cố Định
            </h1>
            <p className="saas-hero-subtitle">
              Cấu hình lịch làm việc chuẩn tuần của công ty (Thứ 2 đến sáng Thứ 7), quy tắc tính công tự động, dung sai đi muộn và danh mục các ca làm việc linh hoạt.
            </p>
          </div>

          {activeTab === 'shifts' && (
            <button 
              type="button"
              className="btn btn-primary"
              onClick={handleCreateShift}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 600, boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)' }}
            >
              <LuPlus size={15} />
              <span>Thêm ca làm việc mới</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SaaS Pill Tabs */}
      <div className="saas-pill-tabs" style={{ marginBottom: '20px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => handleTabChange('schedule')}
          className={`saas-pill-tab ${activeTab === 'schedule' ? 'active' : ''}`}
        >
          <LuCalendarCheck size={15} />
          <span>Lịch làm việc cố định công ty (T2 – Sáng T7)</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeTab === 'schedule' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeTab === 'schedule' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {workingDaysCount > 0 ? `${workingDaysCount} ngày/tuần` : 'Cố định'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('shifts')}
          className={`saas-pill-tab ${activeTab === 'shifts' ? 'active' : ''}`}
        >
          <LuTimer size={15} />
          <span>Danh mục ca làm việc (Shifts)</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeTab === 'shifts' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeTab === 'shifts' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {shifts.length} ca
          </span>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: LỊCH LÀM VIỆC CỐ ĐỊNH (T2 - SÁNG T7)
         ===================================================================== */}
      {activeTab === 'schedule' && (
        <>
          {scheduleMessage.text && (
            <div style={{ padding: '12px 16px', background: scheduleMessage.type === 'danger' ? 'var(--status-danger-bg)' : 'var(--status-success-bg)', border: `1px solid ${scheduleMessage.type === 'danger' ? 'var(--status-danger-border)' : 'var(--status-success-border)'}`, borderRadius: '8px', color: scheduleMessage.type === 'danger' ? 'var(--status-danger-text)' : 'var(--status-success-text)', fontSize: '13px', marginBottom: '20px' }}>
              <span>{scheduleMessage.text}</span>
            </div>
          )}

          {/* Metric Grid: Fixed Schedule */}
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Ngày làm việc / Tuần</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuCalendar size={18} />
                </div>
              </div>
              <div className="saas-metric-value">{workingDaysCount || 6} <span className="saas-metric-unit">ngày</span></div>
              <div className="saas-metric-sub">Áp dụng từ Thứ 2 đến Thứ 7</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Tổng giờ chuẩn tuần</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
                  <LuClock size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#2563eb' }}>{totalStandardHoursWeekly || 44} <span className="saas-metric-unit">giờ</span></div>
              <div className="saas-metric-sub">Chuẩn Bộ Luật Lao động (≤ 48h)</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Ân hạn đi muộn (Grace)</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                  <LuShieldCheck size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#059669' }}>{schedules[0]?.gracePeriodMinutes || 5} <span className="saas-metric-unit">phút</span></div>
              <div className="saas-metric-sub">Check-in ≤ 08:05 không tính trễ</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Tự động tính công</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuSparkles size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#d97706', fontSize: '18px' }}>Đồng bộ Payroll</div>
              <div className="saas-metric-sub">Tự động kết chuyển ngày công</div>
            </div>
          </div>

          {/* SaaS Structured Policy Strip */}
          <div className="saas-card" style={{ padding: '18px 20px', marginBottom: '20px', background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.04) 0%, rgba(59, 130, 246, 0.02) 100%)', border: '1px solid rgba(79, 70, 229, 0.15)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <LuInfo size={16} style={{ color: '#4f46e5' }} />
              <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>Nguyên tắc đối soát công tự động toàn hệ thống:</strong>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '12px' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>Thứ 2 – Thứ 6: Hành chính trọn ca</span>
                <span style={{ color: 'var(--text-secondary)' }}>08:00 – 17:00 (Nghỉ trưa 12:00 – 13:00) ➔ <strong>1.0 ngày công chuẩn</strong></span>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '12px' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>Thứ 7: Ca sáng nửa ngày</span>
                <span style={{ color: 'var(--text-secondary)' }}>08:00 – 12:00 ➔ <strong>0.5 ngày công</strong> (làm tiếp sau 12:00 tính OT)</span>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '12px' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>Chủ nhật & Ngày Lễ: Nghỉ tuần</span>
                <span style={{ color: 'var(--text-secondary)' }}>Nghỉ cố định (0 công) ➔ Nếu check-in sẽ tính <strong>hệ số OT 2.0x / 3.0x</strong></span>
              </div>
            </div>
          </div>

          {/* Schedule Table */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Chi Tiết Cấu Hình Khung Giờ Theo Ngày Trong Tuần</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Nhấp "Sửa" tại từng ngày để điều chỉnh giờ bắt đầu, kết thúc, nghỉ giữa ca hoặc thời gian ân hạn
                </p>
              </div>
            </div>
            <DataTable 
              columns={scheduleColumns}
              data={schedules}
              loading={loadingSchedules}
              emptyTitle="Chưa có cấu hình lịch làm việc"
              emptyDescription="Hệ thống chưa tải được lịch làm việc tuần."
            />
          </div>
        </>
      )}

      {/* =====================================================================
          TAB 2: DANH MỤC CA LÀM VIỆC (SHIFTS)
         ===================================================================== */}
      {activeTab === 'shifts' && (
        <>
          {/* Metric Grid: Shifts */}
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Tổng số ca làm việc</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuClock size={18} />
                </div>
              </div>
              <div className="saas-metric-value">{shifts.length} <span className="saas-metric-unit">ca</span></div>
              <div className="saas-metric-sub">Danh mục toàn hệ thống</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Ca đang hoạt động</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                  <LuShieldCheck size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#059669' }}>{activeShiftCount} <span className="saas-metric-unit">ca</span></div>
              <div className="saas-metric-sub">Sẵn sàng phân công</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Dung sai chuẩn (Grace)</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
                  <LuTimer size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#2563eb' }}>5 <span className="saas-metric-unit">phút</span></div>
              <div className="saas-metric-sub">Ngưỡng ân hạn check-in</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Thời lượng chuẩn</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuLayers size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#d97706' }}>8.0 <span className="saas-metric-unit">giờ/công</span></div>
              <div className="saas-metric-sub">Căn cứ quy đổi bảng lương</div>
            </div>
          </div>

          {/* Shifts Data Table */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Danh Sách Ca Làm Việc Toàn Doanh Nghiệp</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Quản lý chi tiết mã ca, khung giờ vào/ra, nghỉ giữa ca và tính chất ca ngày/đêm
                </p>
              </div>
            </div>
            <DataTable 
              columns={shiftColumns}
              data={shifts}
              loading={loadingShifts}
              actions={shiftActionButtons}
              emptyTitle="Chưa có ca làm việc nào"
              emptyDescription="Nhấn 'Thêm ca làm việc mới' để khởi tạo ca đầu tiên."
            />
          </div>
        </>
      )}

      {/* =====================================================================
          MODAL 1: CẤU HÌNH LỊCH NGÀY TRONG TUẦN (WORK SCHEDULE)
         ===================================================================== */}
      <Modal
        isOpen={showScheduleModal}
        onClose={() => !submittingSchedule && setShowScheduleModal(false)}
        title={editingDay ? `Cấu hình Lịch làm việc — ${editingDay.dayName}` : 'Cấu hình Lịch'}
        maxWidth="500px"
      >
        <form onSubmit={handleSaveSchedule}>
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={scheduleFormData.isWorkingDay}
                onChange={e => {
                  const isWorking = e.target.checked;
                  setScheduleFormData({
                    ...scheduleFormData,
                    isWorkingDay: isWorking,
                    workdayValue: isWorking ? (scheduleFormData.isHalfDay ? 0.5 : 1.0) : 0
                  });
                }}
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
              />
              <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                Ngày làm việc bắt buộc (Có tính công)
              </strong>
            </label>
          </div>

          {scheduleFormData.isWorkingDay && (
            <>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={scheduleFormData.isHalfDay}
                    onChange={e => {
                      const isHalf = e.target.checked;
                      setScheduleFormData({
                        ...scheduleFormData,
                        isHalfDay: isHalf,
                        standardHours: isHalf ? 4 : 8,
                        workdayValue: isHalf ? 0.5 : 1.0,
                        endTime: isHalf ? '12:00' : '17:00'
                      });
                    }}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
                  />
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Làm việc nửa ngày (0.5 công / 4 giờ)
                  </span>
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Giờ bắt đầu *
                  </label>
                  <input
                    type="time"
                    className="form-input"
                    value={scheduleFormData.startTime}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, startTime: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Giờ kết thúc *
                  </label>
                  <input
                    type="time"
                    className="form-input"
                    value={scheduleFormData.endTime}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, endTime: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Bắt đầu nghỉ trưa
                  </label>
                  <input
                    type="time"
                    className="form-input"
                    value={scheduleFormData.breakStartTime}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, breakStartTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Kết thúc nghỉ trưa
                  </label>
                  <input
                    type="time"
                    className="form-input"
                    value={scheduleFormData.breakEndTime}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, breakEndTime: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Số giờ chuẩn (giờ)
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    step="0.5"
                    min="1"
                    max="12"
                    value={scheduleFormData.standardHours}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, standardHours: Number(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Hệ số ngày công
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    step="0.1"
                    min="0"
                    max="2"
                    value={scheduleFormData.workdayValue}
                    onChange={e => setScheduleFormData({ ...scheduleFormData, workdayValue: Number(e.target.value) })}
                    required
                  />
                </div>
              </div>

              <div style={{ marginBottom: '18px' }}>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Dung sai cho phép đi muộn (phút)
                </label>
                <input
                  type="number"
                  className="form-input"
                  min="0"
                  max="60"
                  value={scheduleFormData.gracePeriodMinutes}
                  onChange={e => setScheduleFormData({ ...scheduleFormData, gracePeriodMinutes: Number(e.target.value) })}
                  required
                />
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowScheduleModal(false)}
              disabled={submittingSchedule}
              style={{ fontSize: '13px' }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={submittingSchedule}
              style={{ fontSize: '13px' }}
            >
              {submittingSchedule ? 'Đang lưu...' : 'Lưu cấu hình'}
            </button>
          </div>
        </form>
      </Modal>

      {/* =====================================================================
          MODAL 2: THÊM / SỬA CA LÀM VIỆC (SHIFT)
         ===================================================================== */}
      <Modal
        isOpen={showShiftModal}
        onClose={() => !submittingShift && setShowShiftModal(false)}
        title={editingShift ? 'Chỉnh sửa Ca làm việc' : 'Thêm Ca làm việc Mới'}
        maxWidth="540px"
      >
        <form onSubmit={handleSubmitShift}>
          {shiftError && (
            <div style={{ padding: '8px 12px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '6px', color: 'var(--status-danger-text)', fontSize: '12px', marginBottom: '14px' }}>
              {shiftError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Tên ca làm việc <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                placeholder="VD: Ca Sáng Chuẩn"
                value={shiftFormData.name} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, name: e.target.value })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã ca (Viết hoa không dấu) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                placeholder="VD: MORNING_01"
                value={shiftFormData.code} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} 
                required 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Giờ bắt đầu <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={shiftFormData.startTime} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, startTime: e.target.value })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Giờ kết thúc <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={shiftFormData.endTime} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, endTime: e.target.value })} 
                required 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Bắt đầu nghỉ trưa/giữa ca
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={shiftFormData.breakStartTime} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, breakStartTime: e.target.value })} 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Kết thúc nghỉ trưa/giữa ca
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={shiftFormData.breakEndTime} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, breakEndTime: e.target.value })} 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số giờ tính công (giờ) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="number" 
                step="0.5" 
                min="1" 
                max="24"
                value={shiftFormData.workingHours} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, workingHours: Number(e.target.value) })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Dung sai trễ (phút) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="number" 
                min="0" 
                max="60"
                value={shiftFormData.gracePeriodMinutes} 
                onChange={(e) => setShiftFormData({ ...shiftFormData, gracePeriodMinutes: Number(e.target.value) })} 
                required 
              />
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mô tả thêm
            </label>
            <textarea 
              className="form-input" 
              rows={2}
              placeholder="Ghi chú về đối tượng áp dụng ca này..."
              value={shiftFormData.description} 
              onChange={(e) => setShiftFormData({ ...shiftFormData, description: e.target.value })} 
            />
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={shiftFormData.isActive}
                onChange={(e) => setShiftFormData({ ...shiftFormData, isActive: e.target.checked })}
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
              />
              <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                Kích hoạt ca làm việc này
              </span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowShiftModal(false)}
              disabled={submittingShift}
              style={{ fontSize: '13px' }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={submittingShift}
              style={{ fontSize: '13px' }}
            >
              {submittingShift ? 'Đang lưu...' : (editingShift ? 'Cập nhật ca' : 'Tạo ca làm việc')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog: Delete Shift */}
      <ConfirmationDialog
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, shift: null })}
        onConfirm={executeDeleteShift}
        title="Xác nhận xóa ca làm việc"
        message={`Bạn có chắc chắn muốn xóa ca làm việc "${deleteConfirm.shift?.name}" (${deleteConfirm.shift?.code})? Thao tác này có thể ảnh hưởng đến các bảng phân ca liên quan.`}
        confirmText="Xóa ca làm việc"
        confirmTone="danger"
      />
    </div>
  );
};

export default ShiftManagement;
