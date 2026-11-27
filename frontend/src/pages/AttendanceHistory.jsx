import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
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
  LuHistory,
  LuFilePlus2,
  LuListFilter,
  LuX,
  LuMapPin,
  LuNavigation
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const AttendanceHistory = () => {
  const { user } = useAuth();
  const location = useLocation();
  const isReportView = new URLSearchParams(location.search).get('view') === 'report';
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [editingRecord, setEditingRecord] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editData, setEditData] = useState({ checkIn: '', checkOut: '', status: 'present', reason: '' });
  const [editLoading, setEditLoading] = useState(false);

  // UC-14: Regularization state
  const [showRegModal, setShowRegModal] = useState(false);
  const [regForm, setRegForm] = useState({
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }),
    reasonType: 'forgot_checkin',
    proposedCheckIn: '',
    proposedCheckOut: '',
    reason: '',
    evidenceUrl: ''
  });
  const [regLoading, setRegLoading] = useState(false);
  const [regMessage, setRegMessage] = useState({ type: '', text: '' });

  // UC-33: Audit Trail Modal
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Cấu hình Vị trí GPS Văn phòng (Geofencing) dành riêng cho Admin tại trang Quản lý Chấm công
  const [geoConfig, setGeoConfig] = useState({
    officeName: 'Trụ sở chính (TP. Hồ Chí Minh)',
    latitude: 10.836765,
    longitude: 106.702197,
    radiusMeters: 150,
    strictEnforcement: true,
  });
  const [geoSaving, setGeoSaving] = useState(false);
  const [geoStatusMsg, setGeoStatusMsg] = useState('');
  const [showGeoPanel, setShowGeoPanel] = useState(false);

  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    method: '',
  });

  useEffect(() => {
    fetchRecords();
  }, [page, filters]);

  useEffect(() => {
    if (user?.role === 'admin') {
      api.get('/attendance/geofence-config')
        .then(res => {
          if (res.data?.config) setGeoConfig(res.data.config);
        })
        .catch(() => {});
    }
  }, [user]);

  const handleGetCurrentGpsForOffice = () => {
    setGeoStatusMsg('Đang lấy tọa độ GPS hiện tại từ trình duyệt...');
    if (!navigator.geolocation) {
      setGeoStatusMsg('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const updated = { ...geoConfig, latitude: lat, longitude: lng };
        setGeoConfig(updated);
        try {
          setGeoSaving(true);
          const res = await api.put('/attendance/geofence-config', updated);
          if (res.data?.config) setGeoConfig(res.data.config);
          setGeoStatusMsg(`✓ Đã lấy vị trí hiện tại (${lat}, ${lng}) và lưu làm tọa độ Văn phòng chấm công!`);
        } catch (err) {
          setGeoStatusMsg(err.response?.data?.message || 'Lỗi khi lưu tọa độ văn phòng.');
        } finally {
          setGeoSaving(false);
        }
      },
      () => {
        setGeoStatusMsg('Không thể lấy vị trí GPS tự động. Vui lòng cấp quyền Vị trí (Location) trên trình duyệt hoặc nhập tọa độ bên dưới.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveGeoConfig = async (e) => {
    e.preventDefault();
    try {
      setGeoSaving(true);
      const res = await api.put('/attendance/geofence-config', geoConfig);
      if (res.data?.config) setGeoConfig(res.data.config);
      setGeoStatusMsg('✓ Đã lưu cấu hình tọa độ GPS văn phòng thành công!');
    } catch (err) {
      setGeoStatusMsg(err.response?.data?.message || 'Lỗi khi lưu cấu hình GPS.');
    } finally {
      setGeoSaving(false);
    }
  };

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
      status: record.status || 'present',
      reason: ''
    });
    setShowEditModal(true);
  };

  const handleUpdateRecord = async (e) => {
    e.preventDefault();
    if (!editData.reason) {
      alert('Vui lòng nhập lý do điều chỉnh để lưu vết kiểm toán (Audit Trail)');
      return;
    }
    setEditLoading(true);
    try {
      await api.put(`/attendance/${editingRecord._id}`, {
        checkIn: editData.checkIn || null,
        checkOut: editData.checkOut || null,
        status: editData.status,
        reason: editData.reason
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

  // UC-14: Open regularization modal
  const handleOpenRegularization = (record = null) => {
    setRegMessage({ type: '', text: '' });
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const targetDate = record?.date ? record.date.split('T')[0] : today;

    const toDatetimeLocal = (dateStr) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 16);
    };

    setRegForm({
      date: targetDate,
      reasonType: !record?.checkIn ? 'forgot_checkin' : (!record?.checkOut ? 'forgot_checkout' : 'device_error'),
      proposedCheckIn: record?.checkIn ? toDatetimeLocal(record.checkIn) : `${targetDate}T08:00`,
      proposedCheckOut: record?.checkOut ? toDatetimeLocal(record.checkOut) : `${targetDate}T17:30`,
      reason: '',
      evidenceUrl: ''
    });
    setShowRegModal(true);
  };

  // UC-14: Submit regularization request
  const handleSubmitRegularization = async (e) => {
    e.preventDefault();
    setRegMessage({ type: '', text: '' });
    if (!regForm.reason) {
      setRegMessage({ type: 'danger', text: 'Vui lòng nhập lý do chi tiết giải trình' });
      return;
    }

    try {
      setRegLoading(true);
      const res = await api.post('/regularizations', regForm);
      setRegMessage({ type: 'success', text: res.data.message || 'Gửi đơn giải trình thành công!' });
      setTimeout(() => {
        setShowRegModal(false);
      }, 1500);
    } catch (err) {
      setRegMessage({ type: 'danger', text: err.response?.data?.message || 'Lỗi khi gửi đơn giải trình' });
    } finally {
      setRegLoading(false);
    }
  };

  // UC-33: Open Audit Trail Modal
  const handleOpenAuditTrail = async () => {
    try {
      setShowAuditModal(true);
      setAuditLoading(true);
      const res = await api.get('/attendance/audit-trail');
      setAuditLogs(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setAuditLoading(false);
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
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR = (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự'))) || user?.permissions?.includes('manage_hr');
  const canEdit = user?.role === 'admin' || isHR;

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
            {row.userId?.name || 'Nhân viên'}
            {row.userId?.employeeCode ? ` • ${row.userId.employeeCode}` : ''}
            {row.userId?.department?.name ? ` • Phòng ${row.userId.department.name}` : ''}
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
      header: '4. Phương thức, Vị trí GPS & AI',
      key: 'method',
      render: (row) => {
        const emotionMap = {
          happy: { emoji: '😀', label: 'Vui vẻ', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' },
          neutral: { emoji: '😐', label: 'Bình tĩnh', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)' },
          surprise: { emoji: '😲', label: 'Hứng khởi', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' },
          sad: { emoji: '😢', label: 'Mệt mỏi', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' },
          angry: { emoji: '😠', label: 'Căng thẳng', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
          fear: { emoji: '😨', label: 'Lo âu', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
          disgust: { emoji: '🤢', label: 'Khó chịu', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' }
        };
        const emo = row.emotion ? emotionMap[row.emotion] : null;
        const loc = row.checkInLocation;
        const dist = typeof loc?.distanceMeters === 'number' ? loc.distanceMeters : null;
        const locStatus = loc?.locationStatus || 'in_range';

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}>
              {row.method === 'qr' ? <LuQrCode size={13} /> : <LuSparkles size={13} style={{ color: 'var(--brand-primary)' }} />}
              {row.method === 'qr' ? 'Mã QR' : 'Face ID AI'}
            </span>
            <span
              style={{
                fontSize: '11px',
                color: locStatus === 'out_of_range' ? 'var(--status-danger-text)' : 'var(--status-success-text)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: 500
              }}
              title={
                loc?.latitude && loc?.longitude
                  ? `Tọa độ: ${loc.latitude}, ${loc.longitude} (${loc.officeName || 'Trụ sở chính'})`
                  : 'Xác thực tại văn phòng'
              }
            >
              <LuMapPin size={12} />
              <span>
                {locStatus === 'remote_exempt'
                  ? `Miễn trừ WFH/Công tác${dist !== null ? ` (${dist}m)` : ''}`
                  : dist !== null
                    ? `GPS Hợp lệ (${dist}m)`
                    : 'GPS Văn phòng'}
              </span>
            </span>
            {emo && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: emo.bg,
                  color: emo.color,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <span>{emo.emoji}</span>
                <span>{emo.label}</span>
              </span>
            )}
          </div>
        );
      }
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
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => {
        const isOwnRecord = String(row.userId?._id || row.userId) === String(user?._id);
        return (
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            {user?.role !== 'admin' && isOwnRecord && (
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                onClick={() => handleOpenRegularization(row)}
                title="Gửi giải trình cho ngày này"
              >
                <LuFilePlus2 size={12} style={{ color: 'var(--brand-primary)' }} />
                <span>Giải trình</span>
              </button>
            )}
            {canEdit && (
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
            )}
          </div>
        );
      }
    }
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
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h1 className="saas-hero-title">
              <LuClock size={18} style={{ color: '#4f46e5' }} />
              <span>
                {!canEdit && user?.role === 'manager'
                  ? `${isReportView ? 'Báo Cáo Chấm Công' : 'Giám Sát Chấm Công'} — Phòng ${deptName || 'Ban'}`
                  : (isReportView ? 'Báo Cáo Chấm Công Toàn Công Ty' : 'Nhật Ký & Lịch Sử Chấm Công (Attendance Logs)')}
              </span>
            </h1>
            <p className="saas-hero-subtitle">
              {!canEdit && user?.role === 'manager'
                ? `Theo dõi chi tiết dữ liệu điểm danh, chuyên cần và đơn giải trình của nhân sự thuộc Phòng ${deptName || 'ban'}.`
                : 'Truy vấn vết dữ liệu điểm danh, phát hiện sai lệch, tiếp nhận đơn giải trình và theo dõi vết chỉnh sửa (audit trail) minh bạch.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {user?.role !== 'admin' && (
              <button 
                type="button"
                className="btn btn-primary"
                onClick={() => handleOpenRegularization()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 600, boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)' }}
              >
                <LuFilePlus2 size={15} />
                <span>Gửi giải trình chấm công</span>
              </button>
            )}

            {user?.role === 'admin' && (
              <button 
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowGeoPanel(prev => !prev)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#059669',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  background: showGeoPanel ? 'rgba(16, 185, 129, 0.1)' : undefined
                }}
                title="Mở bảng thiết lập tọa độ GPS văn phòng chấm công"
              >
                <LuMapPin size={15} style={{ color: '#059669' }} />
                <span>Thiết lập vị trí Văn phòng (GPS)</span>
              </button>
            )}

            {canEdit && (
              <button 
                type="button"
                className="btn btn-secondary"
                onClick={handleOpenAuditTrail}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}
              >
                <LuShieldCheck size={15} style={{ color: '#4f46e5' }} />
                <span>Nhật ký Audit Trail</span>
              </button>
            )}

            <button 
              type="button"
              className="btn btn-secondary"
              onClick={handleExport}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}
            >
              <LuDownload size={15} />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* 1.5. Bảng thiết lập Tọa độ GPS Văn phòng (Chỉ dành cho Admin tại trang Quản lý Chấm công) */}
      {user?.role === 'admin' && showGeoPanel && (
        <div className="saas-card" style={{ padding: '18px 20px', marginBottom: '16px', borderLeft: '4px solid #059669' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LuMapPin size={18} style={{ color: '#059669' }} />
                <h3 className="saas-card-title" style={{ margin: 0 }}>
                  Thiết lập Tọa độ GPS Văn phòng & Bán kính Chấm công (Geofencing)
                </h3>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Đặt vị trí GPS chuẩn của công ty để hệ thống kiểm tra khoảng cách khi nhân viên Check-in / Check-out bằng khuôn mặt.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGetCurrentGpsForOffice}
              disabled={geoSaving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                background: '#059669',
                borderColor: '#059669'
              }}
            >
              <LuNavigation size={15} />
              <span>Lấy vị trí hiện tại làm Văn phòng</span>
            </button>
          </div>

          <form onSubmit={handleSaveGeoConfig} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Tên địa điểm văn phòng
              </label>
              <input
                type="text"
                className="form-input"
                value={geoConfig.officeName}
                onChange={(e) => setGeoConfig({ ...geoConfig, officeName: e.target.value })}
                style={{ width: '100%', height: '36px', fontSize: '13px' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Vĩ độ chuẩn (Latitude)
              </label>
              <input
                type="number"
                step="0.000001"
                className="form-input"
                value={geoConfig.latitude}
                onChange={(e) => setGeoConfig({ ...geoConfig, latitude: parseFloat(e.target.value) || 0 })}
                style={{ width: '100%', height: '36px', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Kinh độ chuẩn (Longitude)
              </label>
              <input
                type="number"
                step="0.000001"
                className="form-input"
                value={geoConfig.longitude}
                onChange={(e) => setGeoConfig({ ...geoConfig, longitude: parseFloat(e.target.value) || 0 })}
                style={{ width: '100%', height: '36px', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Bán kính cho phép (mét)
              </label>
              <input
                type="number"
                min="20"
                max="5000"
                className="form-input"
                value={geoConfig.radiusMeters}
                onChange={(e) => setGeoConfig({ ...geoConfig, radiusMeters: parseInt(e.target.value, 10) || 150 })}
                style={{ width: '100%', height: '36px', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
              />
            </div>

            <div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={geoSaving}
                style={{ width: '100%', height: '36px', fontSize: '13px', fontWeight: 600, justifyContent: 'center' }}
              >
                {geoSaving ? 'Đang lưu...' : 'Lưu tọa độ GPS'}
              </button>
            </div>
          </form>

          {geoStatusMsg && (
            <div style={{ marginTop: '10px', fontSize: '12.5px', fontWeight: 600, color: geoStatusMsg.startsWith('✓') ? '#059669' : '#d97706' }}>
              {geoStatusMsg}
            </div>
          )}
        </div>
      )}

      {/* 2. SaaS Operational Metric Grid */}
      <div className="saas-metric-grid">
        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Tổng lượt chấm công</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <LuCalendar size={18} />
            </div>
          </div>
          <div className="saas-metric-value">{total} <span className="saas-metric-unit">lượt</span></div>
          <div className="saas-metric-sub">Dữ liệu ghi nhận trong kỳ</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Tỷ lệ đúng giờ</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuUserCheck size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>
            {records.length > 0 ? `${Math.round((onTimeCount / records.length) * 100)}%` : '100%'}
          </div>
          <div className="saas-metric-sub">Đến đúng khung giờ tiêu chuẩn</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Lượt đi muộn</span>
            <div className="saas-metric-icon" style={{ background: lateCount > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(100, 116, 139, 0.1)', color: lateCount > 0 ? '#d97706' : '#64748b' }}>
              <LuClock size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: lateCount > 0 ? '#d97706' : undefined }}>
            {lateCount} <span className="saas-metric-unit">lượt</span>
          </div>
          <div className="saas-metric-sub">Vượt quá ngưỡng dung sai 5p</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Xác thực Face ID AI</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <LuSparkles size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#2563eb' }}>{faceCount} <span className="saas-metric-unit">lượt</span></div>
          <div className="saas-metric-sub">Nhận diện sinh trắc học trực tiếp</div>
        </div>
      </div>

      {/* 3. Dense Data Table in SaaS Card */}
      <div className="saas-card" style={{ padding: '20px' }}>
        <div className="saas-card-header" style={{ marginBottom: '16px' }}>
          <div>
            <h3 className="saas-card-title">Bảng Vết Chấm Công Chi Tiết (Audit Log)</h3>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              Theo dõi chi tiết thời gian check-in, check-out, phương thức nhận diện và thiết bị
            </p>
          </div>
        </div>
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
      </div>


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

          <div className="form-group" style={{ marginBottom: '18px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--brand-primary)' }}>
              Lý do điều chỉnh (Bắt buộc cho Nhật ký Kiểm toán - Audit Trail) *
            </label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="VD: Cập nhật do nhân viên nộp giải trình quên quẹt thẻ..."
              value={editData.reason}
              onChange={e => setEditData(prev => ({ ...prev, reason: e.target.value }))}
              required
            />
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
              {editLoading ? 'Đang lưu...' : 'Lưu điều chỉnh & Ghi vết'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Attendance Regularization Modal (UC-14) */}
      <Modal
        isOpen={showRegModal}
        onClose={() => setShowRegModal(false)}
        title="Gửi Đơn giải trình chấm công"
        subtitle="Dành cho các ngày thiếu công, lỗi thiết bị hoặc công tác"
        icon={LuFilePlus2}
        maxWidth="500px"
      >
        <form onSubmit={handleSubmitRegularization}>
          {regMessage.text && (
            <div 
              style={{ 
                padding: '10px 12px', 
                borderRadius: '6px', 
                marginBottom: '14px', 
                fontSize: '12px',
                background: regMessage.type === 'success' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                color: regMessage.type === 'success' ? '#10B981' : '#EF4444',
                border: `1px solid ${regMessage.type === 'success' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}`
              }}
            >
              {regMessage.text}
            </div>
          )}

          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Ngày cần giải trình *
            </label>
            <input 
              type="date" 
              className="form-input" 
              value={regForm.date} 
              onChange={e => setRegForm(prev => ({ ...prev, date: e.target.value }))} 
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Loại giải trình *
            </label>
            <select 
              className="form-select" 
              value={regForm.reasonType} 
              onChange={e => setRegForm(prev => ({ ...prev, reasonType: e.target.value }))}
              required
            >
              <option value="forgot_checkin">Quên Check-in lúc vào</option>
              <option value="forgot_checkout">Quên Check-out lúc về</option>
              <option value="device_error">Lỗi thiết bị / Camera Face ID</option>
              <option value="business_trip">Đi công tác ngoài văn phòng</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
                Giờ vào đề xuất
              </label>
              <input 
                type="datetime-local" 
                className="form-input" 
                value={regForm.proposedCheckIn} 
                onChange={e => setRegForm(prev => ({ ...prev, proposedCheckIn: e.target.value }))} 
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
                Giờ ra đề xuất
              </label>
              <input 
                type="datetime-local" 
                className="form-input" 
                value={regForm.proposedCheckOut} 
                onChange={e => setRegForm(prev => ({ ...prev, proposedCheckOut: e.target.value }))} 
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Lý do chi tiết *
            </label>
            <textarea 
              className="form-input" 
              rows={3} 
              placeholder="Mô tả cụ thể sự việc, người xác nhận hoặc lý do..."
              value={regForm.reason} 
              onChange={e => setRegForm(prev => ({ ...prev, reason: e.target.value }))} 
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '18px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              Link tài liệu / Ảnh minh chứng (nếu có)
            </label>
            <input 
              type="text" 
              className="form-input" 
              placeholder="VD: Link ảnh tin nhắn, email xác nhận hoặc phiếu công tác"
              value={regForm.evidenceUrl} 
              onChange={e => setRegForm(prev => ({ ...prev, evidenceUrl: e.target.value }))} 
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowRegModal(false)}
              disabled={regLoading}
              style={{ fontSize: '13px' }}
            >
              Hủy
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={regLoading}
              style={{ fontSize: '13px' }}
            >
              {regLoading ? 'Đang nộp...' : 'Nộp đơn giải trình'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Audit Trail History Modal (UC-33) */}
      <Modal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        title="Nhật ký Kiểm toán Chấm công (Audit Trail)"
        subtitle="Lịch sử các lần can thiệp điều chỉnh dữ liệu chấm công"
        icon={LuShieldCheck}
        maxWidth="800px"
      >
        <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {auditLoading ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Đang tải nhật ký kiểm toán...
            </div>
          ) : auditLogs.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Chưa có lịch sử điều chỉnh chấm công nào được ghi nhận.
            </div>
          ) : (
            <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '8px' }}>Thời gian sửa</th>
                  <th style={{ padding: '8px' }}>Nhân viên</th>
                  <th style={{ padding: '8px' }}>Người sửa</th>
                  <th style={{ padding: '8px' }}>Thay đổi (Cũ &rarr; Mới)</th>
                  <th style={{ padding: '8px' }}>Lý do kiểm toán</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '8px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td style={{ padding: '8px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {log.userId?.name || 'N/A'}
                    </td>
                    <td style={{ padding: '8px', color: 'var(--brand-primary)' }}>
                      {log.modifiedBy?.name || 'Admin'} ({log.modifiedBy?.role})
                    </td>
                    <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>
                      <div>Vào: {log.oldCheckIn ? formatTime(log.oldCheckIn) : '—'} &rarr; <span style={{ color: '#10B981', fontWeight: 600 }}>{log.newCheckIn ? formatTime(log.newCheckIn) : '—'}</span></div>
                      <div>Ra: {log.oldCheckOut ? formatTime(log.oldCheckOut) : '—'} &rarr; <span style={{ color: '#10B981', fontWeight: 600 }}>{log.newCheckOut ? formatTime(log.newCheckOut) : '—'}</span></div>
                    </td>
                    <td style={{ padding: '8px', color: 'var(--text-primary)' }}>
                      {log.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button 
            type="button" 
            className="btn btn-secondary" 
            onClick={() => setShowAuditModal(false)}
            style={{ fontSize: '13px' }}
          >
            Đóng
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default AttendanceHistory;
