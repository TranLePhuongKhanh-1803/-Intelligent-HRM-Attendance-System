import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  LuCalendar, 
  LuChevronLeft, 
  LuChevronRight, 
  LuPlus, 
  LuTrash2,
  LuUsers,
  LuSparkles
} from 'react-icons/lu';
import api from '../services/api';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';
import './WorkCalendar.css';

const WorkCalendar = () => {
  const { user } = useAuth();
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR = user?.role === 'admin' || user?.permissions?.includes('manage_hr') || (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự')));
  const canCreateEvent = isHR || user?.role === 'manager';

  const [events, setEvents] = useState([]);
  const [weeklySchedules, setWeeklySchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, eventId: null });
  const [submitting, setSubmitting] = useState(false);
  
  // Form state
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    date: '',
    target: isHR ? 'All' : (deptName || 'All')
  });

  const MONTH_NAMES = [
    'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
    'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'
  ];

  const WEEK_DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  useEffect(() => {
    fetchEvents();
    fetchWeeklySchedules();
  }, [currentDate, user]);

  const fetchWeeklySchedules = async () => {
    try {
      const res = await api.get('/work-schedules');
      setWeeklySchedules(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching weekly schedules:', err);
    }
  };

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const endpoint = isHR ? '/events/all' : '/events';
      const res = await api.get(endpoint);
      setEvents(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching events:', err);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/events', formData);
      setShowCreateModal(false);
      setFormData({ title: '', description: '', date: '', target: 'All' });
      await fetchEvents();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi tạo sự kiện');
    } finally {
      setSubmitting(false);
    }
  };

  const executeDeleteEvent = async () => {
    if (!deleteConfirm.eventId) return;
    try {
      await api.delete(`/events/${deleteConfirm.eventId}`);
      setDeleteConfirm({ isOpen: false, eventId: null });
      setSelectedEvent(null);
      await fetchEvents();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xóa sự kiện');
    }
  };

  const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const renderCalendarDays = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = getDaysInMonth(year, month);
    const totalCells = Math.ceil((firstDayIndex + daysInMonth) / 7) * 7;
    
    const cells = [];
    const today = new Date();

    for (let i = 0; i < totalCells; i++) {
      if (i < firstDayIndex || i >= firstDayIndex + daysInMonth) {
        cells.push(
          <div 
            key={`empty-${i}`} 
            style={{ 
              minHeight: '90px', 
              background: 'rgba(255, 255, 255, 0.01)', 
              borderRight: '1px solid var(--border-subtle)', 
              borderBottom: '1px solid var(--border-subtle)' 
            }}
          />
        );
      } else {
        const dateNum = i - firstDayIndex + 1;
        const isToday = 
          dateNum === today.getDate() && 
          month === today.getMonth() && 
          year === today.getFullYear();

        const dayOfWeek = (i % 7);
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        const dayEvents = events.filter(e => {
          const eDate = new Date(e.date);
          return eDate.getDate() === dateNum && 
                 eDate.getMonth() === month && 
                 eDate.getFullYear() === year;
        });

        cells.push(
          <div 
            key={`day-${dateNum}`} 
            style={{
              minHeight: '90px',
              padding: '8px',
              borderRight: '1px solid var(--border-subtle)',
              borderBottom: '1px solid var(--border-subtle)',
              background: isToday ? 'rgba(37, 99, 235, 0.06)' : isWeekend ? 'rgba(255, 255, 255, 0.015)' : 'var(--bg-surface)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            {/* Day Number Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span 
                style={{
                  fontSize: '12px',
                  fontWeight: isToday ? 700 : 500,
                  color: isToday ? '#ffffff' : isWeekend ? 'var(--text-muted)' : 'var(--text-primary)',
                  background: isToday ? 'var(--brand-primary)' : 'transparent',
                  borderRadius: isToday ? '4px' : '0',
                  padding: isToday ? '1px 6px' : '0',
                  fontVariantNumeric: 'tabular-nums'
                }}
              >
                {dateNum}
              </span>
              {isToday && (
                <span style={{ fontSize: '10px', color: 'var(--brand-primary)', fontWeight: 600, textTransform: 'uppercase' }}>
                  Hôm nay
                </span>
              )}
            </div>

            {/* Event List in Cell */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '2px', overflow: 'hidden' }}>
              {dayEvents.map(evt => {
                const isAll = evt.target === 'All';
                return (
                  <button 
                    key={evt._id} 
                    type="button"
                    onClick={() => setSelectedEvent(evt)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 6px',
                      borderRadius: '4px',
                      background: isAll ? 'rgba(37, 99, 235, 0.12)' : 'rgba(168, 85, 247, 0.12)',
                      border: `1px solid ${isAll ? 'rgba(37, 99, 235, 0.25)' : 'rgba(168, 85, 247, 0.25)'}`,
                      color: isAll ? '#38bdf8' : '#c084fc',
                      fontSize: '11px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      width: '100%'
                    }}
                    title={evt.title}
                  >
                    <span 
                      style={{ 
                        width: '5px', 
                        height: '5px', 
                        borderRadius: '50%', 
                        background: isAll ? 'var(--brand-primary)' : '#c084fc', 
                        flexShrink: 0 
                      }} 
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {evt.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }
    }

    return cells;
  };

  const formatDateString = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  const currentMonthEvents = events.filter(e => {
    const d = new Date(e.date);
    return d.getMonth() === currentDate.getMonth() && d.getFullYear() === currentDate.getFullYear();
  });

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
            <LuCalendar style={{ color: 'var(--brand-primary)' }} />
            Lịch Làm Việc & Sự Kiện Doanh Nghiệp
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Theo dõi sự kiện nội bộ, lịch làm việc và hoạt động của doanh nghiệp
          </p>
        </div>

        {canCreateEvent && (
          <button 
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormData({
                title: '',
                description: '',
                date: new Date().toISOString().split('T')[0],
                target: isHR ? 'All' : (deptName || 'All')
              });
              setShowCreateModal(true);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
          >
            <LuPlus size={16} />
            <span>{isHR ? 'Tạo lịch / sự kiện mới' : `Tạo lịch phòng ${deptName || 'ban'}`}</span>
          </button>
        )}
      </div>

      {/* 1.5. Fixed Weekly Work Schedule Strip (Cấu hình ca làm việc tiêu chuẩn trong tuần) */}
      {weeklySchedules.length > 0 && (
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '14px 16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <LuSparkles size={14} style={{ color: 'var(--brand-primary)' }} />
              <span>Khung giờ làm việc cố định trong tuần (Áp dụng toàn hệ thống)</span>
            </div>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 500 }}>
              Tự động đồng bộ với trạm chấm công AI
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: '8px',
            }}
          >
            {weeklySchedules.map((day) => {
              const isOff = day.isOff || !day.isWorkingDay;
              const isHalf = day.isHalfDay;
              const isTodayDay = new Date().getDay() === day.dayOfWeek;
              return (
                <div
                  key={day.dayOfWeek}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: isTodayDay ? '1.5px solid var(--brand-primary)' : '1px solid var(--border-subtle)',
                    background: isTodayDay ? 'rgba(37, 99, 235, 0.06)' : 'var(--bg-elevated)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                    <strong style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{day.dayName}</strong>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '999px',
                        background: isOff ? 'rgba(239, 68, 68, 0.12)' : isHalf ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                        color: isOff ? '#ef4444' : isHalf ? '#d97706' : '#10b981',
                      }}
                    >
                      {isOff ? 'Nghỉ OFF' : `${day.workdayValue || 1} công`}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: isOff ? 'var(--text-muted)' : 'var(--brand-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {isOff ? 'Ngày nghỉ tuần' : `${day.startTime} – ${day.endTime}`}
                  </div>
                </div>
              );
            })}
          </div>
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
            Sự kiện trong tháng
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {currentMonthEvents.length}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Toàn công ty (All)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {currentMonthEvents.filter(e => e.target === 'All').length}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Sự kiện phòng ban
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-info-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {currentMonthEvents.filter(e => e.target !== 'All').length}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Phạm vi hiển thị
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginTop: '4px' }}>
            {isHR ? 'Toàn công ty' : (deptName ? `Phòng ${deptName}` : 'Cá nhân')}
          </div>
        </div>
      </div>

      {/* 3. Compact Enterprise Calendar Container */}
      <div 
        style={{ 
          background: 'var(--bg-surface)', 
          borderRadius: '8px', 
          border: '1px solid var(--border-subtle)',
          overflow: 'hidden'
        }}
      >
        {/* Calendar Navigation Toolbar */}
        <div 
          style={{ 
            padding: '12px 16px', 
            borderBottom: '1px solid var(--border-subtle)', 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            background: 'rgba(255, 255, 255, 0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button 
              type="button"
              className="btn btn-secondary" 
              style={{ padding: '4px 10px', height: '32px' }} 
              onClick={handlePrevMonth}
              title="Tháng trước"
            >
              <LuChevronLeft size={15} />
            </button>
            <button 
              type="button"
              className="btn btn-secondary" 
              style={{ padding: '4px 12px', height: '32px', fontSize: '12px', fontWeight: 600 }}
              onClick={() => setCurrentDate(new Date())}
            >
              Hôm nay
            </button>
            <button 
              type="button"
              className="btn btn-secondary" 
              style={{ padding: '4px 10px', height: '32px' }} 
              onClick={handleNextMonth}
              title="Tháng sau"
            >
              <LuChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Weekday Labels Header */}
        <div 
          style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(7, 1fr)', 
            background: 'var(--bg-elevated)', 
            borderBottom: '1px solid var(--border-subtle)' 
          }}
        >
          {WEEK_DAYS.map(day => (
            <div 
              key={day} 
              style={{ 
                padding: '8px 4px', 
                textAlign: 'center', 
                fontSize: '11px', 
                fontWeight: 600, 
                color: 'var(--text-muted)', 
                textTransform: 'uppercase',
                borderRight: '1px solid var(--border-subtle)'
              }}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Day Grid */}
        {loading ? (
          <div style={{ padding: '32px 0' }}>
            <LoadingState message="Đang tải sự kiện lịch..." minHeight="180px" />
          </div>
        ) : (
          <div 
            style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(7, 1fr)' 
            }}
          >
            {renderCalendarDays()}
          </div>
        )}
      </div>

      {/* 4. Modal: Create Event */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !submitting && setShowCreateModal(false)}
        title="Tạo Sự Kiện / Lịch Làm Việc Mới"
        maxWidth="500px"
      >
        <form onSubmit={handleCreateSubmit}>
          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Tiêu đề sự kiện <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <input 
              type="text" 
              className="form-input" 
              required 
              placeholder="VD: Họp tổng kết quý, Team building..."
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày diễn ra <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type="date" 
                className="form-input" 
                required 
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Đối tượng tham gia
              </label>
              {isHR ? (
                <select 
                  className="form-select" 
                  value={formData.target}
                  onChange={(e) => setFormData({ ...formData, target: e.target.value })}
                >
                  <option value="All">Toàn công ty (All)</option>
                  <option value="IT">Phòng IT</option>
                  <option value="HR">Phòng HR</option>
                  <option value="Accounting">Phòng Kế toán</option>
                  <option value="Marketing">Phòng Marketing</option>
                </select>
              ) : (
                <input
                  type="text"
                  className="form-input"
                  value={`Phòng ${deptName || 'Bộ phận'}`}
                  disabled
                />
              )}
            </div>
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Nội dung mô tả chi tiết
            </label>
            <textarea 
              className="form-input" 
              rows={3}
              placeholder="Ghi rõ thời gian, địa điểm hoặc link tham dự..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowCreateModal(false)}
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
              {submitting ? 'Đang tạo...' : 'Tạo sự kiện'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Modal: View Event Detail */}
      <Modal
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title="Chi tiết sự kiện"
        maxWidth="480px"
      >
        {selectedEvent && (
          <div>
            <h3 style={{ margin: '0 0 8px', color: 'var(--text-primary)', fontSize: '16px', fontWeight: 600 }}>
              {selectedEvent.title}
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
              📅 Ngày: <strong style={{ color: 'var(--brand-primary)', fontVariantNumeric: 'tabular-nums' }}>{formatDateString(selectedEvent.date)}</strong> • Đối tượng: <strong style={{ color: 'var(--text-primary)' }}>{selectedEvent.target === 'All' ? 'Toàn công ty' : selectedEvent.target}</strong>
            </div>
            
            <div style={{ background: 'var(--bg-canvas)', padding: '12px 14px', borderRadius: '6px', border: '1px solid var(--border-subtle)', marginBottom: '18px', minHeight: '60px', color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.5' }}>
              {selectedEvent.description || 'Không có mô tả chi tiết.'}
            </div>

            <div style={{ display: 'flex', justifyContent: (isHR || String(selectedEvent.createdBy?._id || selectedEvent.createdBy) === String(user?._id)) ? 'space-between' : 'flex-end', alignItems: 'center' }}>
              {(isHR || String(selectedEvent.createdBy?._id || selectedEvent.createdBy) === String(user?._id)) && (
                <button 
                  type="button" 
                  className="btn btn-danger"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                  onClick={() => setDeleteConfirm({ isOpen: true, eventId: selectedEvent._id })}
                >
                  <LuTrash2 size={14} />
                  <span>Xóa sự kiện</span>
                </button>
              )}
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setSelectedEvent(null)}
                style={{ fontSize: '13px' }}
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 6. Confirmation Dialog for Delete Event */}
      <ConfirmationDialog
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, eventId: null })}
        onConfirm={executeDeleteEvent}
        title="Xác nhận xóa sự kiện"
        message="Bạn có chắc chắn muốn xóa sự kiện này khỏi lịch làm việc của công ty?"
        confirmText="Xóa sự kiện"
        confirmTone="danger"
      />
    </div>
  );
};

export default WorkCalendar;
