import React, { useState, useEffect } from 'react';
import { 
  LuSearch, 
  LuDownload, 
  LuCalendar, 
  LuPencil, 
  LuClock, 
  LuUserCheck,
  LuShieldCheck,
  LuFileText,
  LuSparkles,
  LuQrCode,
  LuHistory
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const AttendanceHistory = () => {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [editingRecord, setEditingRecord] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editData, setEditData] = useState({ checkIn: '', checkOut: '', status: 'present' });
  const [editLoading, setEditLoading] = useState(false);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    method: '',
  });

  useEffect(() => {
    fetchRecords();
  }, [page, filters]);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const params = { page, limit: 15, ...filters };
      Object.keys(params).forEach(key => !params[key] && delete params[key]);
      
      const res = await api.get('/attendance', { params });
      setRecords(res.data.records || []);
      setTotal(res.data.total || 0);
    } catch (err) {
      console.error('Error fetching attendance history:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const params = { ...filters };
      Object.keys(params).forEach(key => !params[key] && delete params[key]);
      
      const res = await api.get('/attendance/export', { 
        params, 
        responseType: 'blob' 
      });
      
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `attendance-report-${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Lỗi khi xuất báo cáo!');
    }
  };

  const handleEditClick = (record) => {
    setEditingRecord(record);
    const toDatetimeLocal = (dateStr) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 16);
    };

    setEditData({
      checkIn: toDatetimeLocal(record.checkIn),
      checkOut: toDatetimeLocal(record.checkOut),
      status: record.status || 'present'
    });
    setShowEditModal(true);
  };

  const handleUpdateRecord = async (e) => {
    e.preventDefault();
    setEditLoading(true);
    try {
      await api.put(`/attendance/${editingRecord._id}`, {
        checkIn: editData.checkIn || null,
        checkOut: editData.checkOut || null,
        status: editData.status
      });
      setShowEditModal(false);
      setEditingRecord(null);
      fetchRecords();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật.');
    } finally {
      setEditLoading(false);
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    const parts = dateStr.split('-');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const totalPages = Math.ceil(total / 15);
  const canEdit = user?.role === 'admin' || user?.role === 'manager';

  // Stats calculation for operational stat strip
  const onTimeCount = records.filter(r => r.status === 'present').length;
  const lateCount = records.filter(r => r.status === 'late' || (r.lateMinutes && r.lateMinutes > 0)).length;
  const faceCount = records.filter(r => r.method === 'face' || !r.method).length;

  // 7 Standard Columns per Spec: 1. Date, 2. Check-in, 3. Check-out, 4. Method, 5. Late/Early status, 6. Working duration, 7. Attendance status
  const columns = [
    {
      header: '1. Ngày & Nhân sự',
      key: 'date',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
              {formatDate(row.date)}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({row.shift?.name || 'Ca chuẩn'})
            </span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {row.userId?.name || 'Nhân viên'} {row.userId?.employeeCode ? `• ${row.userId.employeeCode}` : ''}
          </div>
        </div>
      )
    },
    {
      header: '2. Giờ vào',
      key: 'checkIn',
      render: (row) => (
        <span style={{ fontWeight: 600, color: row.checkIn ? 'var(--status-success-text)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(row.checkIn)}
        </span>
      )
    },
    {
      header: '3. Giờ ra',
      key: 'checkOut',
      render: (row) => (
        <span style={{ fontWeight: 600, color: row.checkOut ? 'var(--text-primary)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(row.checkOut)}
        </span>
      )
    },
    {
      header: '4. Phương thức',
      key: 'method',
      render: (row) => (
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          {row.method === 'qr' ? <LuQrCode size={13} /> : <LuSparkles size={13} style={{ color: 'var(--brand-primary)' }} />}
          {row.method === 'qr' ? 'Mã QR' : 'Face ID AI'}
        </span>
      )
    },
    {
      header: '5. Đi muộn / Về sớm',
      key: 'lateEarly',
      render: (row) => {
        const isLate = row.lateMinutes > 0;
        const isEarly = row.earlyLeaveMinutes > 0;
        if (!isLate && !isEarly) {
          return <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Đúng giờ</span>;
        }
        return (
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {isLate && (
              <StatusBadge status="late" text={`Muộn ${row.lateMinutes}p`} size="sm" />
            )}
            {isEarly && (
              <StatusBadge status="warning" text={`Sớm ${row.earlyLeaveMinutes}p`} size="sm" />
            )}
          </div>
        );
      }
    },
    {
      header: '6. Thời lượng',
      key: 'workingMinutes',
      render: (row) => {
        const mins = row.workingMinutes || 0;
        const hours = Math.floor(mins / 60);
        const remMins = mins % 60;
        return (
          <span style={{ fontWeight: 500, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
            {hours > 0 ? `${hours}h ${remMins}p` : `${mins} phút`}
          </span>
        );
      }
    },
    {
      header: '7. Trạng thái',
      key: 'status',
      render: (row) => {
        const isPresent = row.status === 'present';
        const isLate = row.status === 'late';
        const isIncomplete = row.status === 'incomplete';
        return (
          <StatusBadge 
            status={isPresent ? 'on_time' : isLate ? 'late' : isIncomplete ? 'incomplete' : 'absent'}
            text={isPresent ? 'Đúng giờ' : isLate ? 'Đi muộn' : isIncomplete ? 'Thiếu giờ' : 'Vắng mặt'}
            size="sm"
          />
        );
      }
    },
    ...(canEdit ? [{
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <button 
          type="button"
          className="btn btn-secondary" 
          style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          onClick={() => handleEditClick(row)}
          title="Điều chỉnh giờ chấm công"
        >
          <LuPencil size={12} />
          <span>Sửa</span>
        </button>
      )
    }] : [])
  ];

  // Single Compact Integrated Filter Toolbar (48px height)
  const filterElement = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <LuCalendar size={14} style={{ color: 'var(--text-muted)' }} />
        <input
          type="date"
          className="form-input"
          style={{ width: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
          value={filters.startDate}
          onChange={(e) => {
            setFilters({ ...filters, startDate: e.target.value });
            setPage(1);
          }}
          title="Từ ngày"
        />
        <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>–</span>
        <input
          type="date"
          className="form-input"
          style={{ width: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
          value={filters.endDate}
          onChange={(e) => {
            setFilters({ ...filters, endDate: e.target.value });
            setPage(1);
          }}
          title="Đến ngày"
        />
      </div>

      <select
        className="form-select"
        style={{ width: '150px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
        value={filters.method}
        onChange={(e) => {
          setFilters({ ...filters, method: e.target.value });
          setPage(1);
        }}
      >
        <option value="">Tất cả phương thức</option>
        <option value="face">Face ID AI</option>
        <option value="qr">Mã QR Code</option>
      </select>
    </div>
  );

  const actionElement = (
    <button 
      type="button"
      className="btn btn-secondary" 
      onClick={handleExport}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuDownload size={14} />
      <span>Xuất CSV</span>
    </button>
  );

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. Page Header */}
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
            <LuHistory style={{ color: 'var(--brand-primary)' }} />
            Nhật ký & Lịch sử Chấm công
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Kiểm toán dữ liệu điểm danh thực tế của toàn bộ cán bộ nhân viên
          </p>
        </div>

        <button 
          type="button"
          className="btn btn-secondary"
          onClick={handleExport}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
        >
          <LuDownload size={15} />
          <span>Xuất Báo Cáo CSV</span>
        </button>
      </div>

      {/* 2. Operational 1-Line Metric Bar */}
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
            Tổng lượt chấm công
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {total}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tỷ lệ đúng giờ
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {records.length > 0 ? `${Math.round((onTimeCount / records.length) * 100)}%` : '100%'}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Lượt đi muộn
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: lateCount > 0 ? 'var(--status-warning-text)' : 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {lateCount}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Xác thực Face ID AI
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {faceCount}
          </div>
        </div>
      </div>

      {/* 3. Dense Data Table */}
      <DataTable
        columns={columns}
        data={records}
        loading={loading}
        filters={filterElement}
        actions={actionElement}
        page={page}
        totalPages={totalPages}
        totalItems={total}
        onPageChange={setPage}
        emptyTitle="Không tìm thấy dữ liệu chấm công"
        emptyDescription="Không có bản ghi điểm danh nào phù hợp với bộ lọc ngày và phương thức."
      />

      {/* 4. Manual Audit Adjustment Modal (UC-33) */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Điều chỉnh giờ chấm công"
        subtitle={`Nhân viên: ${editingRecord?.userId?.name || ''}`}
        icon={LuPencil}
        maxWidth="440px"
      >
        <form onSubmit={handleUpdateRecord}>
          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Giờ vào ca (Check-in)
            </label>
            <input 
              type="datetime-local" 
              className="form-input" 
              value={editData.checkIn} 
              onChange={e => setEditData(prev => ({ ...prev, checkIn: e.target.value }))} 
            />
          </div>

          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Giờ tan ca (Check-out)
            </label>
            <input 
              type="datetime-local" 
              className="form-input" 
              value={editData.checkOut} 
              onChange={e => setEditData(prev => ({ ...prev, checkOut: e.target.value }))} 
            />
          </div>

          <div className="form-group" style={{ marginBottom: '18px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Trạng thái ghi nhận
            </label>
            <select 
              className="form-select" 
              value={editData.status} 
              onChange={e => setEditData(prev => ({ ...prev, status: e.target.value }))}
            >
              <option value="present">Đúng giờ</option>
              <option value="late">Đi muộn</option>
              <option value="incomplete">Thiếu giờ công</option>
              <option value="absent">Vắng mặt</option>
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowEditModal(false)}
              disabled={editLoading}
              style={{ fontSize: '13px' }}
            >
              Hủy
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={editLoading}
              style={{ fontSize: '13px' }}
            >
              {editLoading ? 'Đang lưu...' : 'Lưu điều chỉnh'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AttendanceHistory;
