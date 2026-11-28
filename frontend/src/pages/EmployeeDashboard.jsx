import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  LuCalendar,
  LuClock,
  LuCheck,
  LuCamera,
  LuSparkles,
  LuBellRing,
  LuFileText,
  LuInbox,
  LuChevronRight,
  LuSend,
  LuFlame,
  LuQrCode,
  LuShieldCheck,
  LuDollarSign,
  LuTriangleAlert,
  LuRefreshCw
} from 'react-icons/lu';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

// Helper function for face cropping (Face recognition helper — PRESERVED 100%)
const createFaceCropBase64 = (videoElement, detection, quality = 0.9) => {
  const box = detection?.detection?.box || detection?.box;
  if (!box || !videoElement?.videoWidth || !videoElement?.videoHeight) {
    return null;
  }

  const paddingX = box.width * 0.35;
  const paddingY = box.height * 0.45;
  const sourceX = Math.max(0, box.x - paddingX);
  const sourceY = Math.max(0, box.y - paddingY);
  const sourceWidth = Math.min(videoElement.videoWidth - sourceX, box.width + paddingX * 2);
  const sourceHeight = Math.min(videoElement.videoHeight - sourceY, box.height + paddingY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 320;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(videoElement, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', quality);
};

const EMO_MAP = {
  happy: { emoji: '😀', label: 'Vui vẻ', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' },
  neutral: { emoji: '😐', label: 'Bình tĩnh', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)' },
  surprise: { emoji: '😲', label: 'Hứng khởi', color: '#d97706', bg: 'rgba(245, 158, 11, 0.12)' },
  sad: { emoji: '😢', label: 'Mệt mỏi', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' },
  angry: { emoji: '😠', label: 'Căng thẳng', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
  fear: { emoji: '😨', label: 'Lo âu', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
  disgust: { emoji: '🤢', label: 'Khó chịu', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' }
};

const EmployeeDashboard = () => {
  const { user, refreshUser } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [myAttendance, setMyAttendance] = useState([]);
  const [todayRecord, setTodayRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [announcements, setAnnouncements] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [weeklySchedules, setWeeklySchedules] = useState([]);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);

  // Face Registration States (KEEP AS-IS)
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [processingFace, setProcessingFace] = useState(false);
  const [faceStatus, setFaceStatus] = useState('');
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => {
    fetchMyAttendance();
    fetchWorkspaceInfo();
    return () => {
      stopCamera();
    };
  }, [month]);

  useEffect(() => {
    if (!socket) return;
    const handleNewAnnouncement = (newAnn) => {
      if (!newAnn || !newAnn._id) return;
      setAnnouncements((prev) => {
        if (prev.some((a) => a._id === newAnn._id)) return prev;
        return [newAnn, ...prev].slice(0, 8);
      });
    };
    socket.on('announcement:new', handleNewAnnouncement);
    return () => {
      socket.off('announcement:new', handleNewAnnouncement);
    };
  }, [socket]);

  const fetchWorkspaceInfo = async () => {
    try {
      const [annRes, evtRes, schRes] = await Promise.all([
        api.get('/announcements/active').catch(() => ({ data: [] })),
        api.get('/events').catch(() => ({ data: [] })),
        api.get('/work-schedules').catch(() => ({ data: [] })),
      ]);
      setAnnouncements(Array.isArray(annRes.data) ? annRes.data : []);
      setUpcomingEvents(Array.isArray(evtRes.data) ? evtRes.data : []);
      setWeeklySchedules(Array.isArray(schRes.data) ? schRes.data : []);
    } catch (err) {
      console.error('Lỗi tải dữ liệu bảng tin & lịch làm việc:', err);
    }
  };

  // Model loading for face registration (KEEP AS-IS)
  const loadFaceModels = async () => {
    try {
      setFaceStatus('Đang tải mô hình AI FaceNet...');
      const faceapi = await import('face-api.js');
      const MODEL_URL = '/models';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      setModelsLoaded(true);
      setFaceStatus('Mô hình đã sẵn sàng. Hãy nhìn thẳng vào camera.');
      return faceapi;
    } catch (err) {
      console.error(err);
      setFaceStatus('Lỗi: Không thể tải mô hình khuôn mặt.');
      return null;
    }
  };

  const startCamera = async () => {
    try {
      setFaceStatus('Đang khởi động camera...');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      if (!modelsLoaded) await loadFaceModels();
      else setFaceStatus('Hãy nhìn thẳng vào camera và nhấn Lưu dữ liệu Face ID');
    } catch (err) {
      setFaceStatus('Lỗi: Không thể truy cập camera. Vui lòng cấp quyền.');
    }
  };

  useEffect(() => {
    if (showFaceModal && cameraActive && streamRef.current && videoRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [showFaceModal, cameraActive]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // Face sample capture (DeepFace 512D multi-sample flow — KEEP AS-IS)
  const captureMyFace = async () => {
    if (!videoRef.current || processingFace) return;
    setProcessingFace(true);

    const TOTAL_SAMPLES = 3;
    const collectedImages = [];

    try {
      const faceapi = await import('face-api.js');

      for (let i = 0; i < TOTAL_SAMPLES; i++) {
        setFaceStatus(`Đang chụp mẫu ${i + 1}/${TOTAL_SAMPLES}... Hãy nhìn thẳng vào camera.`);
        
        if (i > 0) {
          setFaceStatus(`Xin hãy xoay nhẹ đầu sang ${i === 1 ? 'trái' : 'phải'}... (${i + 1}/${TOTAL_SAMPLES})`);
          await new Promise(r => setTimeout(r, 1500));
        }

        const detection = await faceapi.detectSingleFace(videoRef.current).withFaceLandmarks();

        if (!detection) {
          setFaceStatus(`Không tìm thấy khuôn mặt ở mẫu ${i + 1}. Vui lòng nhìn thẳng camera và thử lại.`);
          setProcessingFace(false);
          return;
        }

        const faceBox = detection.detection.box;
        const frameArea = videoRef.current.videoWidth * videoRef.current.videoHeight;
        const faceArea = faceBox.width * faceBox.height;
        if (!frameArea || faceArea / frameArea < 0.05) {
          setFaceStatus(`Khuôn mặt ở mẫu ${i + 1} còn quá xa camera. Vui lòng tiến gần hơn.`);
          setProcessingFace(false);
          return;
        }

        const base64Image = createFaceCropBase64(videoRef.current, detection, 0.9);
        if (!base64Image) {
          setFaceStatus(`Lỗi xử lý ảnh ở mẫu ${i + 1}. Thử lại.`);
          setProcessingFace(false);
          return;
        }

        collectedImages.push(base64Image);
      }

      setFaceStatus('Đang trích xuất vector 512 chiều qua DeepFace AI...');
      await api.put('/auth/me/face', { images: collectedImages });

      setFaceStatus('✅ Đăng ký khuôn mặt thành công!');
      await refreshUser();
      setTimeout(() => {
        stopCamera();
        setShowFaceModal(false);
      }, 1500);
    } catch (err) {
      console.error(err);
      setFaceStatus(err.response?.data?.message || 'Lỗi khi lưu dữ liệu khuôn mặt.');
    } finally {
      setProcessingFace(false);
    }
  };

  const handleDeleteFace = async () => {
    setDeleteLoading(true);
    try {
      await api.delete('/auth/me/face');
      await refreshUser();
      setShowDeleteConfirm(false);
    } catch (err) {
      console.error(err);
    } finally {
      setDeleteLoading(false);
    }
  };

  const fetchMyAttendance = async () => {
    try {
      setLoading(true);
      const [year, mon] = month.split('-');
      const startDate = `${year}-${mon}-01`;
      const lastDay = new Date(year, mon, 0).getDate();
      const endDate = `${year}-${mon}-${String(lastDay).padStart(2, '0')}`;

      const res = await api.get('/attendance/my', {
        params: { startDate, endDate, limit: 50 },
      });

      const records = res.data.records || [];
      setMyAttendance(records);

      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      const todayRec = records.find(r => r.date === today);
      setTodayRecord(todayRec || null);
    } catch (err) {
      console.error('Error fetching employee attendance:', err);
    } finally {
      setLoading(false);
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

  const presentDays = myAttendance.filter(r => r.status === 'present').length;
  const lateDays = myAttendance.filter(r => r.status === 'late' || (r.lateMinutes && r.lateMinutes > 0)).length;
  const totalDays = myAttendance.length;

  const todaySchedule = useMemo(() => {
    const dow = new Date().getDay();
    return weeklySchedules.find(s => s.dayOfWeek === dow) || null;
  }, [weeklySchedules]);

  if (loading && myAttendance.length === 0) {
    return <LoadingState message="Đang tải dữ liệu không gian làm việc..." minHeight="360px" />;
  }

  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const posName = typeof user?.position === 'object' ? user?.position?.name : user?.position;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '100%' }}>
      {/* 1. HERO BANNER: Greeting, Role Context & Face ID Enrollment */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '20px 24px',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #2563eb, #6366f1)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.15rem',
              fontWeight: 800,
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
            }}
          >
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
                Xin chào, {user?.name || 'Nhân sự'}
              </h1>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 9px',
                  borderRadius: '999px',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: '#2563eb',
                  border: '1px solid rgba(37, 99, 235, 0.25)',
                }}
              >
                {user?.employeeCode || 'NV'}
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '2px 9px',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#059669',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                }}
              >
                {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
              </span>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
              Phòng <strong style={{ color: 'var(--text-primary)' }}>{deptName || 'Chuyên môn'}</strong> • Chức vụ: <strong style={{ color: 'var(--text-primary)' }}>{posName || 'Nhân viên'}</strong>
              {todaySchedule && (
                <span>
                  {' '}• Ca hôm nay ({todaySchedule.dayName}):{' '}
                  <strong style={{ color: todaySchedule.isWorkingDay ? '#2563eb' : 'var(--text-muted)' }}>
                    {todaySchedule.isWorkingDay ? `${todaySchedule.startTime} – ${todaySchedule.endTime}` : 'Ngày nghỉ tuần'}
                  </strong>
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Face ID Status & Quick Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {user?.hasFaceData ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  padding: '7px 12px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#059669',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                }}
              >
                <LuShieldCheck size={15} />
                <span>Face ID: Đã kích hoạt</span>
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowDeleteConfirm(true)}
                style={{ padding: '7px 12px', fontSize: '0.78rem' }}
                title="Xóa để thiết lập lại Face ID"
              >
                Đặt lại Face ID
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowFaceModal(true);
                startCamera();
              }}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                fontSize: '0.8125rem',
                fontWeight: 600,
              }}
            >
              <LuCamera size={15} />
              <span>+ Đăng ký Face ID</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              fetchMyAttendance();
              fetchWorkspaceInfo();
            }}
            style={{ padding: '7px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <LuRefreshCw size={14} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 2. TOP ROW: 4 KPI METRIC CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        {/* KPI 1: Tổng công tháng */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(37, 99, 235, 0.12)',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LuCalendar size={18} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Tổng công tháng
              </span>
            </div>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                padding: '3px 7px',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.72rem',
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {totalDays}
            </span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', background: 'rgba(37, 99, 235, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
              ngày đã ghi nhận
            </span>
          </div>
        </div>

        {/* KPI 2: Đúng giờ */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LuCheck size={18} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Chấm công đúng giờ
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {presentDays}
            </span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#059669', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
              {totalDays > 0 ? `${Math.round((presentDays / totalDays) * 100)}% chuyên cần` : '100% đúng giờ'}
            </span>
          </div>
        </div>

        {/* KPI 3: Đi muộn */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: lateDays > 0 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(6, 182, 212, 0.12)',
                color: lateDays > 0 ? '#d97706' : '#0891b2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LuClock size={18} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Số lần đi muộn
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {lateDays}
            </span>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: lateDays > 0 ? '#d97706' : '#059669',
                background: lateDays > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                padding: '2px 8px',
                borderRadius: '999px',
              }}
            >
              {lateDays > 0 ? 'Cần lưu ý giờ vào ca' : 'Không vi phạm'}
            </span>
          </div>
        </div>

        {/* KPI 4: Quỹ phép năm */}
        <div
          onClick={() => navigate('/leave')}
          title="Nhấn để tạo đơn xin nghỉ phép hoặc giải trình"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(139, 92, 246, 0.12)',
                color: '#8b5cf6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LuFileText size={18} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Quỹ phép năm khả dụng
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {user?.leaveQuota !== undefined ? user?.leaveQuota : 12}
            </span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
              ngày phép có hưởng lương
            </span>
          </div>
        </div>
      </div>

      {/* 3. MAIN TWO-COLUMN BENTO GRID */}
      <div
        className="employee-bento-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.85fr) minmax(320px, 1fr)',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: TODAY TERMINAL + ATTENDANCE HISTORY TABLE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
          {/* Today Shift & Quick Action Card */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Trạng thái ca làm việc hôm nay
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '50%',
                      background: todayRecord ? '#10b981' : '#f59e0b',
                      display: 'inline-block',
                    }}
                  />
                  <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>
                    {todayRecord
                      ? todayRecord.status === 'present'
                        ? 'Đã điểm danh đúng giờ'
                        : todayRecord.status === 'late'
                          ? 'Đã điểm danh (Đi muộn)'
                          : 'Đang trong ca làm việc'
                      : 'Chưa điểm danh ca hôm nay'}
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Link
                  to="/attendance"
                  className="btn btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <LuCamera size={15} />
                  <span>Chấm công Camera AI</span>
                </Link>
                <Link
                  to="/leave"
                  className="btn btn-secondary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <LuSend size={14} />
                  <span>Xin nghỉ phép</span>
                </Link>
                <Link
                  to="/overtime"
                  className="btn btn-secondary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <LuFlame size={14} />
                  <span>Đăng ký OT</span>
                </Link>
              </div>
            </div>

            {/* Today Metrics Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '12px',
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Giờ vào ca (Check-in)</div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: todayRecord?.checkIn ? '#059669' : 'var(--text-secondary)', marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todayRecord?.checkIn)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Giờ tan ca (Check-out)</div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: todayRecord?.checkOut ? '#2563eb' : 'var(--text-secondary)', marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todayRecord?.checkOut)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Khung giờ chuẩn hôm nay</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                  {todaySchedule
                    ? todaySchedule.isWorkingDay
                      ? `${todaySchedule.startTime} – ${todaySchedule.endTime}`
                      : 'Nghỉ cuối tuần'
                    : '08:00 – 17:00'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Cảm xúc AI ghi nhận</div>
                <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '4px' }}>
                  {todayRecord?.emotion && EMO_MAP[todayRecord.emotion] ? (
                    <span style={{ color: EMO_MAP[todayRecord.emotion].color }}>
                      {EMO_MAP[todayRecord.emotion].emoji} {EMO_MAP[todayRecord.emotion].label}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>Chưa ghi nhận</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Personal Attendance History Card */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Nhật ký chấm công cá nhân (Tháng {month.split('-')[1]}/{month.split('-')[0]})
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Lịch sử điểm danh Face ID & phân tích cảm xúc AI của bạn trong tháng
                </span>
              </div>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {myAttendance.length} lượt ghi nhận
              </span>
            </div>

            {myAttendance.length === 0 ? (
              <div style={{ padding: '44px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                  }}
                >
                  <LuInbox size={20} />
                </div>
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Chưa có dữ liệu chấm công cho tháng này
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: '400px' }}>
                  Dữ liệu giờ vào/ra và cảm xúc AI sẽ tự động cập nhật ngay khi bạn thực hiện điểm danh tại Camera AI.
                </span>
              </div>
            ) : (
              <div style={{ overflowX: 'auto', width: '100%' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Ngày
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Ca làm việc
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Giờ vào
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Giờ ra
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Đi muộn
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        Phương thức & Cảm xúc AI
                      </th>
                      <th style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase', textAlign: 'right' }}>
                        Trạng thái
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {myAttendance.map((rec) => {
                      const emo = rec.emotion ? EMO_MAP[rec.emotion] : null;
                      return (
                        <tr
                          key={rec._id}
                          style={{
                            height: '46px',
                            borderBottom: '1px solid var(--border-color)',
                          }}
                        >
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {formatDate(rec.date)}
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {rec.shift?.name || 'Ca tiêu chuẩn'}
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap', color: rec.checkIn ? '#059669' : 'var(--text-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                            {formatTime(rec.checkIn)}
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap', color: rec.checkOut ? '#2563eb' : 'var(--text-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                            {formatTime(rec.checkOut)}
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{ color: rec.lateMinutes > 0 ? '#d97706' : 'var(--text-muted)', fontWeight: rec.lateMinutes > 0 ? 700 : 400 }}>
                              {rec.lateMinutes ? `${rec.lateMinutes} phút` : '0p'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  padding: '2px 7px',
                                  borderRadius: '6px',
                                  background: rec.method === 'face' ? 'rgba(37, 99, 235, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                                  color: rec.method === 'face' ? '#2563eb' : '#d97706',
                                }}
                              >
                                {rec.method === 'face' ? <LuCamera size={11} /> : <LuQrCode size={11} />}
                                {rec.method === 'qr' ? 'Mã QR' : 'Face ID'}
                              </span>
                              {emo && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 600,
                                    padding: '2px 7px',
                                    borderRadius: '6px',
                                    background: emo.bg,
                                    color: emo.color,
                                  }}
                                >
                                  {emo.emoji} {emo.label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '8px 14px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                            <StatusBadge
                              status={
                                rec.status === 'present'
                                  ? 'on_time'
                                  : rec.status === 'late'
                                    ? 'late'
                                    : rec.status === 'incomplete'
                                      ? 'incomplete'
                                      : 'absent'
                              }
                              size="sm"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: ANNOUNCEMENTS + WORK CALENDAR & WEEKLY SCHEDULE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
          {/* Card 1: Bảng tin Nội bộ */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LuBellRing size={16} color="#2563eb" />
                <span>Bảng tin Nội bộ</span>
              </h3>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: '#2563eb',
                }}
              >
                {announcements.length} bản tin mới
              </span>
            </div>

            {announcements.length === 0 ? (
              <div
                style={{
                  padding: '20px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  textAlign: 'center',
                  fontSize: '12.5px',
                  color: 'var(--text-muted)',
                }}
              >
                Hiện chưa có thông báo nội bộ mới nào.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {announcements.slice(0, 4).map((item) => {
                  const isAll = !item.department || item.department === 'All';
                  return (
                    <div
                      key={item._id}
                      onClick={() => setSelectedAnnouncement(item)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: isAll ? 'rgba(37, 99, 235, 0.12)' : 'rgba(139, 92, 246, 0.12)',
                            color: isAll ? '#2563eb' : '#8b5cf6',
                          }}
                        >
                          {isAll ? 'Toàn công ty' : `Phòng ${item.department}`}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : ''}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)', marginBottom: '3px' }}>
                        {item.title}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.45,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {item.content}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 2: Lịch Làm Việc & Sự Kiện Sắp Tới */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LuCalendar size={16} color="#0891b2" />
                <span>Lịch Làm Việc & Sự Kiện</span>
              </h3>
              <Link
                to="/calendar"
                style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', textDecoration: 'none' }}
              >
                Xem lịch →
              </Link>
            </div>

            {/* Upcoming Events */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              {upcomingEvents.length > 0 ? (
                upcomingEvents.slice(0, 3).map((evt) => (
                  <div
                    key={evt._id}
                    onClick={() => navigate('/calendar')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'rgba(37, 99, 235, 0.06)',
                      border: '1px solid rgba(37, 99, 235, 0.18)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <strong style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                        📅 {evt.title}
                      </strong>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#2563eb', flexShrink: 0 }}>
                        {evt.date ? new Date(evt.date).toLocaleDateString('vi-VN') : ''}
                      </span>
                    </div>
                    {evt.description && (
                      <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {evt.description}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '6px 0' }}>
                  Chưa có sự kiện đột xuất nào trong tháng này.
                </div>
              )}
            </div>

            {/* Weekly Fixed Schedule Summary */}
            {weeklySchedules.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Khung giờ làm việc cố định hàng tuần
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {weeklySchedules.map((d) => {
                    const isOff = d.isOff || !d.isWorkingDay;
                    const isTodayDay = new Date().getDay() === d.dayOfWeek;
                    return (
                      <div
                        key={d.dayOfWeek}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '12px',
                          padding: '5px 8px',
                          borderRadius: '6px',
                          background: isTodayDay ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                        }}
                      >
                        <span style={{ fontWeight: isTodayDay ? 700 : 500, color: isTodayDay ? '#2563eb' : 'var(--text-secondary)' }}>
                          {d.dayName} {isTodayDay ? '(Hôm nay)' : ''}
                        </span>
                        <span
                          style={{
                            fontWeight: 600,
                            color: isOff ? 'var(--text-muted)' : 'var(--text-primary)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {isOff ? 'Nghỉ OFF' : `${d.startTime} – ${d.endTime} (${d.workdayValue} công)`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Read Full Announcement */}
      <Modal
        isOpen={Boolean(selectedAnnouncement)}
        onClose={() => setSelectedAnnouncement(null)}
        title="Chi tiết Bản tin Nội bộ"
        maxWidth="500px"
      >
        {selectedAnnouncement && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  background: 'rgba(37, 99, 235, 0.12)',
                  color: '#2563eb',
                }}
              >
                {!selectedAnnouncement.department || selectedAnnouncement.department === 'All'
                  ? 'Toàn công ty'
                  : `Phòng ${selectedAnnouncement.department}`}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Đăng ngày: {selectedAnnouncement.createdAt ? new Date(selectedAnnouncement.createdAt).toLocaleDateString('vi-VN') : '—'}
              </span>
            </div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {selectedAnnouncement.title}
            </h3>
            <div
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                fontSize: '13.5px',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
              }}
            >
              {selectedAnnouncement.content}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => setSelectedAnnouncement(null)}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Face Registration Modal (DeepFace 512D multi-sample flow — PRESERVED 100%) */}
      <Modal
        isOpen={showFaceModal}
        onClose={() => {
          stopCamera();
          setShowFaceModal(false);
        }}
        title="Đăng Ký Khuôn Mặt (Face ID)"
        maxWidth="480px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ position: 'relative', width: '100%', height: '260px', background: '#000', borderRadius: '8px', overflow: 'hidden' }}>
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted 
              style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
            />
            {!cameraActive && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.8125rem' }}>
                Đang mở camera...
              </div>
            )}
          </div>

          <div style={{ padding: '10px 12px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {faceStatus || 'Hãy nhìn thẳng vào khung hình để hệ thống quét trích xuất vector khuôn mặt.'}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            {!cameraActive && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={startCamera}
                disabled={processingFace}
              >
                Bật Camera
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                stopCamera();
                setShowFaceModal(false);
              }}
              disabled={processingFace}
            >
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={captureMyFace}
              disabled={processingFace || !cameraActive}
            >
              {processingFace ? 'Đang phân tích...' : 'Lưu dữ liệu Face ID'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirmation Dialog: Delete Face ID */}
      <ConfirmationDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteFace}
        title="Xóa dữ liệu Face ID"
        message="Bạn có chắc chắn muốn xóa dữ liệu khuôn mặt đã đăng ký? Sau khi xóa bạn cần đăng ký lại để sử dụng tính năng chấm công Face ID."
        confirmText="Xóa Face ID"
        confirmTone="danger"
        isLoading={deleteLoading}
      />

      <style>{`
        @media (max-width: 1120px) {
          .employee-bento-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};

export default EmployeeDashboard;
