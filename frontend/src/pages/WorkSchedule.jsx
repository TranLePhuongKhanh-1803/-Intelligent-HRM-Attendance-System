import React, { useState, useEffect } from 'react';
import { 
  LuClock, 
  LuCalendar, 
  LuPencil, 
  LuInfo, 
  LuShieldCheck, 
  LuCalendarCheck,
  LuSparkles
} from 'react-icons/lu';
import api from '../services/api';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const WorkSchedule = () => {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingDay, setEditingDay] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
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
  const [message, setMessage] = useState({ type: '', text: '' });

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const res = await api.get('/work-schedules');
      setSchedules(res.data || []);
    } catch (err) {
      console.error('Error fetching work schedules:', err);
      setMessage({ type: 'danger', text: 'Không thể tải cấu hình lịch làm việc.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
  }, []);

  const handleEdit = (schedule) => {
    setEditingDay(schedule);
    setFormData({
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
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/work-schedules/${editingDay._id || editingDay.dayOfWeek}`, formData);
      setMessage({ type: 'success', text: `Đã cập nhật cấu hình làm việc cho ${editingDay.dayName}.` });
      setShowModal(false);
      await fetchSchedules();
    } catch (err) {
      setMessage({ type: 'danger', text: err.response?.data?.message || 'Có lỗi xảy ra khi lưu lịch.' });
    } finally {
      setSubmitting(false);
    }
  };

  const workingDaysCount = schedules.filter(s => s.isWorkingDay).length;
  const totalStandardHoursWeekly = schedules.reduce((sum, s) => sum + (s.isWorkingDay ? (s.standardHours || 0) : 0), 0);

  const columns = [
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
          onClick={() => handleEdit(row)}
          title="Chỉnh sửa lịch ngày này"
        >
          <LuPencil size={12} />
          <span>Sửa</span>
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
            <LuClock style={{ color: 'var(--brand-primary)' }} />
            Lịch Làm Việc Chuẩn Tuần (Standard Schedule)
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Cấu hình thời gian làm việc chuẩn áp dụng mặc định cho toàn công ty, tự động tính công và trễ/sớm
          </p>
        </div>
      </div>

      {message.text && (
        <div style={{ padding: '10px 14px', background: message.type === 'danger' ? 'var(--status-danger-bg)' : 'var(--status-success-bg)', border: `1px solid ${message.type === 'danger' ? 'var(--status-danger-border)' : 'var(--status-success-border)'}`, borderRadius: '6px', color: message.type === 'danger' ? 'var(--status-danger-text)' : 'var(--status-success-text)', fontSize: '13px', marginBottom: '16px' }}>
          <span>{message.text}</span>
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
            Ngày làm việc / Tuần
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {workingDaysCount} ngày
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tổng giờ chuẩn tuần
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {totalStandardHoursWeekly} giờ
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Ân hạn đi muộn (Grace)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            5 phút
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tự động tính công
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginTop: '4px' }}>
            Đồng bộ Payroll
          </div>
        </div>
      </div>

      {/* 3. Operational Policy Strip */}
      <div style={{ padding: '12px 16px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '8px', marginBottom: '16px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
        <LuInfo size={18} style={{ color: 'var(--brand-primary)', flexShrink: 0, marginTop: '2px' }} />
        <div style={{ fontSize: '12px', lineHeight: '1.5', color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '2px' }}>Nguyên tắc đối soát công tự động:</strong>
          • <strong>T2 – T6:</strong> 08:00 – 17:00 (Nghỉ trưa 12:00 – 13:00) = 1.0 ngày công chuẩn.<br />
          • <strong>Thứ 7:</strong> 08:00 – 12:00 = 0.5 ngày công (Làm tiếp sau 12:00 tính thêm giờ OT).<br />
          • <strong>Chủ nhật & Ngày lễ:</strong> Nghỉ cố định (0 công), đi làm sẽ tính thêm hệ số OT 2.0x / 3.0x.
        </div>
      </div>

      {/* 4. Dense Data Table */}
      <DataTable 
        columns={columns}
        data={schedules}
        loading={loading}
        emptyTitle="Chưa có cấu hình lịch làm việc"
        emptyDescription="Hệ thống chưa tải được lịch làm việc tuần."
      />

      {/* 5. Modal: Edit Work Schedule Day */}
      <Modal
        isOpen={showModal}
        onClose={() => !submitting && setShowModal(false)}
        title={editingDay ? `Cấu hình Lịch làm việc — ${editingDay.dayName}` : 'Cấu hình Lịch'}
        maxWidth="500px"
      >
        <form onSubmit={handleSave}>
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formData.isWorkingDay}
                onChange={e => {
                  const isWorking = e.target.checked;
                  setFormData({
                    ...formData,
                    isWorkingDay: isWorking,
                    workdayValue: isWorking ? (formData.isHalfDay ? 0.5 : 1.0) : 0
                  });
                }}
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
              />
              <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                Ngày làm việc bắt buộc (Có tính công)
              </strong>
            </label>
          </div>

          {formData.isWorkingDay && (
            <>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.isHalfDay}
                    onChange={e => {
                      const isHalf = e.target.checked;
                      setFormData({
                        ...formData,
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
                    value={formData.startTime}
                    onChange={e => setFormData({ ...formData, startTime: e.target.value })}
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
                    value={formData.endTime}
                    onChange={e => setFormData({ ...formData, endTime: e.target.value })}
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
                    value={formData.breakStartTime}
                    onChange={e => setFormData({ ...formData, breakStartTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Kết thúc nghỉ trưa
                  </label>
                  <input
                    type="time"
                    className="form-input"
                    value={formData.breakEndTime}
                    onChange={e => setFormData({ ...formData, breakEndTime: e.target.value })}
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
                    value={formData.standardHours}
                    onChange={e => setFormData({ ...formData, standardHours: Number(e.target.value) })}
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
                    value={formData.workdayValue}
                    onChange={e => setFormData({ ...formData, workdayValue: Number(e.target.value) })}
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
                  value={formData.gracePeriodMinutes}
                  onChange={e => setFormData({ ...formData, gracePeriodMinutes: Number(e.target.value) })}
                  required
                />
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowModal(false)}
              disabled={submitting}
              style={{ fontSize: '13px' }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={submitting}
              style={{ fontSize: '13px' }}
            >
              {submitting ? 'Đang lưu...' : 'Lưu cấu hình'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default WorkSchedule;
